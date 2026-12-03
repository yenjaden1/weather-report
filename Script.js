// ---------- Настройки ----------
const DEFAULT_PHOTO = 'images/city.jpg';   // положите сюда своё фото
const FPS_LIMIT = 30;                       // для обоев важно не грузить компьютер
const MAX_RAIN = 700;                       // максимум капель на Full HD
const MAX_SNOW = 350;                       // максимум снежинок на Full HD


// Что включено в каждой погоде (0..1)
const WEATHER = {
    clear:  {wind:0.1,  rain: 0, snow: 0, fog: 0,    cloud: 0 },
    cloudy: {wind:0.1,  rain: 0, snow: 0, fog: 0.1,  cloud: 0.6 },
    rain:   {wind:0.22,  rain: 1, snow: 0, fog: 0.15, cloud: 0.8 },
    snow:   {wind:0.1,  rain: 0, snow: 1, fog: 0.2,  cloud: 0.55 },
    fog:    {wind:0.1,  rain: 0, snow: 0, fog: 0.95, cloud: 0.5 },
    storm:  {wind:0.5,  rain: 1, snow: 0, fog: 0.2,  cloud: 1, lightning: true },
    drizzle: {wind:0.13, rain: 0.3, snow: 0, fog: 0.1, cloud: 0.5}

};

// ---------- Элементы ----------
const root = document.documentElement;
const bg = document.getElementById('bg');
const fogEl = document.getElementById('fog');
const flash = document.getElementById('flash');
const panel = document.getElementById('panel');
const intensityInput = document.getElementById('intensity');
const canvas = document.getElementById('weather');
const ctx = canvas.getContext('2d');


// ---------- Состояние ----------
let target = WEATHER.clear;
let intensity = parseFloat(intensityInput.value);
const level = {wind:0.1, rain: 0, snow: 0, fog: 0, cloud: 0 };   // текущие значения, плавно догоняют цель
const rain = [];
const snow = [];
let areaScale = 1;
let lightningTimer = null;

// ---------- Размер холста ----------
function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(window.innerWidth * dpr);
    canvas.height = Math.floor(window.innerHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    areaScale = Math.min(1.5, (window.innerWidth * window.innerHeight) / (1920 * 1080));
}
window.addEventListener('resize', resize);
resize();

// ---------- Частицы ----------
function newDrop(initial) {
    const depth = Math.random();                 // 0 - далеко, 1 - близко
    const spread = window.innerHeight * level.wind;   // на сколько ветер сдвинет каплю вправо за время падения
    return {
        x: Math.random() * (window.innerWidth + 200 + spread) - 100 - spread,
        y: initial ? Math.random() * window.innerHeight : -20,
        len: 8 + depth * 18,
        speed: 500 + depth * 700,
        alpha: 0.2 + depth * 0.35
    };
}

function newFlake(initial) {
    const depth = Math.random();
    return {
        x: Math.random() * window.innerWidth,
        y: initial ? Math.random() * window.innerHeight : -10,
        r: 1 + depth * 2.6,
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
        f.x += Math.sin(time * 0.8 + f.phase) * f.sway * dt;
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
        ctx.lineWidth = 1;
        for (const d of rain) {                  // группируем по прозрачности не нужно: рисуем по одной
            ctx.strokeStyle = `rgba(205, 220, 240, ${d.alpha})`;
            ctx.beginPath();
            ctx.moveTo(d.x, d.y);
            ctx.lineTo(d.x - d.len * level.wind, d.y - d.len);
            ctx.stroke();
        }
    }

    if (snow.length) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.beginPath();
        for (const f of snow) {
            ctx.moveTo(f.x + f.r, f.y);
            ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        }
        ctx.fill();
    }
}

// ---------- Главный цикл ----------
let last = performance.now();
function frame(now) {
    requestAnimationFrame(frame);
    const elapsed = now - last;
    if (elapsed < 1000 / FPS_LIMIT) return;
    const dt = Math.min(elapsed / 1000, 0.1);
    last = now;

    // плавное приближение к цели (около 3-4 секунд)
    const k = 1 - Math.exp(-dt * 1.2);
    level.rain  += (target.rain * intensity - level.rain) * k;
    level.snow  += (target.snow * intensity - level.snow) * k;
    level.fog   += (target.fog - level.fog) * k;
    level.cloud += (target.cloud - level.cloud) * k;
    level.wind += (target.wind - level.wind) * k;

    updateRain(dt, Math.round(MAX_RAIN * areaScale * level.rain));
    updateSnow(dt, Math.round(MAX_SNOW * areaScale * level.snow), now / 1000);
    draw();

    root.style.setProperty('--cloud', level.cloud.toFixed(3));
    root.style.setProperty('--fog', level.fog.toFixed(3));
}
requestAnimationFrame(frame);

// ---------- Гроза ----------
function scheduleLightning() {
    clearTimeout(lightningTimer);
    if (!target.lightning) return;
    lightningTimer = setTimeout(() => {
        flash.classList.remove('on');
        void flash.offsetWidth;                  // перезапуск анимации
        flash.classList.add('on');
        scheduleLightning();
    }, 3000 + Math.random() * 9000);
}

// ---------- Управление ----------
function setWeather(name) {
    target = WEATHER[name];
    scheduleLightning();
}

document.getElementById('weatherButtons').addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    setActive('weatherButtons', btn);
    setWeather(btn.dataset.weather);
});

document.getElementById('timeButtons').addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    setActive('timeButtons', btn);
    document.body.dataset.time = btn.dataset.time;
});

function setActive(groupId, btn) {
    document.querySelectorAll(`#${groupId} button`).forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
}

intensityInput.addEventListener('input', () => {
    intensity = parseFloat(intensityInput.value);
});

document.getElementById('photo').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (file) bg.style.backgroundImage = `url(${URL.createObjectURL(file)})`;
});

window.addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() === 'h') panel.classList.toggle('hidden');
});

// ---------- Фото по умолчанию ----------
const probe = new Image();
probe.onload = () => { bg.style.backgroundImage = `url(${DEFAULT_PHOTO})`; };
probe.src = DEFAULT_PHOTO;                   // если файла нет, остаётся запасной градиент