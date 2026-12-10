// Настройки
const FPS_LIMIT = 30;
const MAX_RAIN = 700;                       // максимум капель на Full HD
const MAX_SNOW = 350;                       // максимум снежинок на Full HD
const RAIN_ALPHA = [0.20, 0.30, 0.40];   // прозрачность слоёв: дальний, средний, ближний
const RAIN_WIDTH = [0.8, 1.0, 1.4];      // толщина линии по слоям для дождя

//  Элементы
const root = document.documentElement;
const bg = document.getElementById('bg');
const fogEl = document.getElementById('fog');
const flash = document.getElementById('flash');
const canvas = document.getElementById('weather');
const ctx = canvas.getContext('2d');


//  Состояние
let target = WEATHER.clear;
let intensity = 0.7;
const level = {wind:0.1, rain: 0, snow: 0, fog: 0, cloud: 0 };   // текущие значения, плавно догоняют цель
const rain = [];
const snow = [];
let areaScale = 1;
let lightningTimer = null;
let scene = SCENES.city;
let shownScene = null;
let shownWeather = null;

//  Размер холста
function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(window.innerWidth * dpr);
    canvas.height = Math.floor(window.innerHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    areaScale = Math.min(1.5, (window.innerWidth * window.innerHeight) / (1920 * 1080));
}
window.addEventListener('resize', resize);
resize();

//  Частицы
function makeSnowSprite() {
    const c = document.createElement('canvas');
    c.width = c.height = 32;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
    grad.addColorStop(0.5, 'rgba(255, 255, 255, 0.85)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 32, 32);
    return c;
}
const snowSprite = makeSnowSprite();
function newDrop(initial) {
    const depth = Math.random();                 // 0 - далеко, 1 - близко
    const spread = window.innerHeight * level.wind;   // на сколько ветер сдвинет каплю вправо за время падения
    return {
        x: Math.random() * (window.innerWidth + 200 + spread) - 100 - spread,
        y: initial ? Math.random() * window.innerHeight : -20,
        len: 10 + depth * 22,
        speed: 500 + depth * 700,
        layer: Math.min(2, Math.floor(depth * 3))
    };
}

function newFlake(initial) {
    const depth = Math.random();
    return {
        x: Math.random() * window.innerWidth,
        y: initial ? Math.random() * window.innerHeight : -10,
        r: 2 + depth * depth * 3.5,
        alpha: 0.55 + depth * 0.45,       // дальние снежинки бледнее
        speed: 40 + depth * 90,
        phase: Math.random() * Math.PI * 2,
        sway: 10 + depth * 25
    };
}

function updateRain(dt, desired) {
    for (let i = rain.length - 1; i >= 0; i--) {
        const d = rain[i];
        d.y += d.speed * dt;
        d.x += d.speed  * level.wind * dt;
        if (d.y > window.innerHeight + 20) {
            if (rain.length > desired) rain.splice(i, 1);
            else Object.assign(d, newDrop(false));
        }
    }
    const add = Math.min(desired - rain.length, 25);   // добавляем постепенно
    for (let i = 0; i < add; i++) rain.push(newDrop(true));
}

function updateSnow(dt, desired, time) {
    for (let i = snow.length - 1; i >= 0; i--) {
        const f = snow[i];
        f.y += f.speed * dt;
        f.x += (Math.sin(time * 0.8 + f.phase) * f.sway + level.wind * 80) * dt;
        if (f.x > window.innerWidth + 10) f.x = -10;
        else if (f.x < -10) f.x = window.innerWidth + 10;
        if (f.y > window.innerHeight + 10) {
            if (snow.length > desired) snow.splice(i, 1);
            else Object.assign(f, newFlake(false));
        }
    }
    const add = Math.min(desired - snow.length, 10);
    for (let i = 0; i < add; i++) snow.push(newFlake(true));
}

function draw() {
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

    if (rain.length) {
        for (let layer = 0; layer < 3; layer++) {
            ctx.lineWidth = RAIN_WIDTH[layer];
            ctx.strokeStyle = `rgba(215, 228, 245, ${RAIN_ALPHA[layer]})`;
            ctx.beginPath();
            for (const d of rain) {
                if (d.layer !== layer) continue;       // рисуем только капли этого слоя
                ctx.moveTo(d.x, d.y);
                ctx.lineTo(d.x - d.len * level.wind, d.y - d.len);
            }
            ctx.stroke();                              // один вызов на целый слой
        }
    }

    if (snow.length) {
        for (const f of snow) {
            ctx.globalAlpha = f.alpha;
            ctx.drawImage(snowSprite, f.x - f.r, f.y - f.r, f.r * 2, f.r * 2);
        }
        ctx.globalAlpha = 1;
    }
}

//  Главный цикл
let last = performance.now();
let lastCloud = -1;
let lastFog = -1;
let wasDrawing = false;
function frame(now) {
    requestAnimationFrame(frame);
    const elapsed = now - last;
    if (elapsed < 1000 / FPS_LIMIT) return;
    const dt = Math.min(elapsed / 1000, 0.1);
    last = now;

    // плавное приближение к цели (около 3-4 секунд)
    const k = 1 - Math.exp(-dt * 1.2);
    level.rain  += (target.rain * intensity * scene.mult.rain - level.rain) * k;
    level.snow  += (target.snow * intensity * scene.mult.snow - level.snow) * k;
    level.fog   += (Math.min(1, target.fog * scene.mult.fog) - level.fog) * k;
    level.cloud += (Math.min(1, target.cloud * scene.mult.cloud) - level.cloud) * k;
    level.wind += (target.wind - level.wind) * k;

    updateRain(dt, Math.round(MAX_RAIN * areaScale * level.rain));
    updateSnow(dt, Math.round(MAX_SNOW * areaScale * level.snow), now / 1000);

    const hasParticles = rain.length > 0 || snow.length > 0;
    if (hasParticles || wasDrawing) draw();   // последний кадр чтобы стереть остатки
    wasDrawing = hasParticles;

    if (Math.abs(level.cloud - lastCloud) > 0.002) {
        root.style.setProperty('--cloud', level.cloud.toFixed(3));
        lastCloud = level.cloud;
    }
    if (Math.abs(level.fog - lastFog) > 0.002) {
        root.style.setProperty('--fog', level.fog.toFixed(3));
        fogEl.style.display = level.fog < 0.01 ? 'none' : 'block';
        lastFog = level.fog;
    }
}
requestAnimationFrame(frame);

// Гроза
function scheduleLightning() {
    if (!target.lightning) {
        clearTimeout(lightningTimer);
        lightningTimer = null;
        return;
    }
    if (lightningTimer) return;
    lightningTimer = setTimeout(() => {
        flash.classList.remove('on');
        void flash.offsetWidth;                  // перезапуск анимации
        flash.classList.add('on');
        lightningTimer = null;
        scheduleLightning();
    }, 3000 + Math.random() * 9000);
}

// Плавная смена фото: новое грузится в скрытый слой, потом слои меняются
const photoLayers = [document.getElementById('photoA'), document.getElementById('photoB')];
let activeLayer = 0;

function showPhoto(url) {
    const probe = new Image();
    probe.onload = () => {
        const next = photoLayers[1 - activeLayer];
        const prev = photoLayers[activeLayer];
        next.style.backgroundImage = `url("${url}")`;
        next.classList.add('visible');
        prev.classList.remove('visible');
        activeLayer = 1 - activeLayer;
    };
    probe.onerror = () => console.warn('Не удалось загрузить фото:', url);
    probe.src = url;
}

// Применить состояние, пришедшее из главного процесса
function applyState(s) {
    if (s.weather !== shownWeather) {
        shownWeather = s.weather;
        target = { ...WEATHER[s.weather] };
    }
    if (s.wind !== null) target.wind = s.wind;
    intensity = s.intensity;

    if (s.scene !== shownScene && SCENES[s.scene]) {
        shownScene = s.scene;
        scene = SCENES[s.scene];
        showPhoto(scene.photo);
    }
    document.body.dataset.time = s.time;
    scheduleLightning();
}

window.api.getState().then(applyState);
window.api.onState(applyState);
