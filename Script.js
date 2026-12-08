// Настройки
const FPS_LIMIT = 30;
const MAX_RAIN = 700;                       // максимум капель на Full HD
const MAX_SNOW = 350;                       // максимум снежинок на Full HD
const RAIN_ALPHA = [0.20, 0.30, 0.40];   // прозрачность слоёв: дальний, средний, ближний
const RAIN_WIDTH = [0.8, 1.0, 1.4];      // толщина линии по слоям для дождя

// Что включено в каждой погоде
const WEATHER = {
    clear:  {wind:0.1,  rain: 0, snow: 0, fog: 0,    cloud: 0 },
    cloudy: {wind:0.1,  rain: 0, snow: 0, fog: 0.1,  cloud: 0.6 },
    rain:   {wind:0.22,  rain: 1, snow: 0, fog: 0.15, cloud: 0.8 },
    snow:   {wind:0.1,  rain: 0, snow: 1, fog: 0.2,  cloud: 0.55 },
    fog:    {wind:0.1,  rain: 0, snow: 0, fog: 0.95, cloud: 0.5 },
    storm:  {wind:0.5,  rain: 1, snow: 0, fog: 0.2,  cloud: 1, lightning: true },
    drizzle: {wind:0.13, rain: 0.3, snow: 0, fog: 0.1, cloud: 0.5}
};
// Сцены
const SCENES = {
    city: {
        title: 'Город',
        photo: 'images/city_wp.jpg',
        mult: { rain: 1, snow: 1, fog: 1, cloud: 1 }
    },
    forest: {
        title: 'Лес',
        photo: 'images/forest_wp.jpg',
        mult: { rain: 0.9, snow: 1.2, fog: 1.3, cloud: 0.9 }
    }
};
//  Элементы
const root = document.documentElement;
const bg = document.getElementById('bg');
const fogEl = document.getElementById('fog');
const flash = document.getElementById('flash');
const panel = document.getElementById('panel');
const intensityInput = document.getElementById('intensity');
const canvas = document.getElementById('weather');
const ctx = canvas.getContext('2d');


//  Состояние
let target = WEATHER.clear;
let intensity = parseFloat(intensityInput.value);
const level = {wind:0.1, rain: 0, snow: 0, fog: 0, cloud: 0 };   // текущие значения, плавно догоняют цель
const rain = [];
const snow = [];
let areaScale = 1;
let lightningTimer = null;
let scene = SCENES.city;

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
    clearTimeout(lightningTimer);
    if (!target.lightning) return;
    lightningTimer = setTimeout(() => {
        flash.classList.remove('on');
        void flash.offsetWidth;                  // перезапуск анимации
        flash.classList.add('on');
        scheduleLightning();
    }, 3000 + Math.random() * 9000);
}

// Управление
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


window.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT') return;
    if (e.key.toLowerCase() === 'h') panel.classList.toggle('hidden');
});




//Реальная погода (Open-Meteo)
const cityForm = document.getElementById('cityForm');
const cityInput = document.getElementById('cityInput');
const statusEl = document.getElementById('status');
const REFRESH_MS = 15 * 60 * 1000;            // обновлять раз в 15 минут
let currentCity = localStorage.getItem('city') || '';

// Код погоды Open-Meteo - состояние из таблицы WEATHER
function codeToWeather(code) {
    if (code === 0 || code === 1) return 'clear';
    if (code === 2 || code === 3) return 'cloudy';
    if (code === 45 || code === 48) return 'fog';
    if (code >= 51 && code <= 57) return 'drizzle';
    if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return 'rain';
    if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
    if (code >= 95) return 'storm';
    return 'cloudy';
}

// Название города - координаты
async function findCity(name) {
    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=1&language=ru`;
    const response = await fetch(url);
    const data = await response.json();
    if (!data.results || data.results.length === 0) return null;
    return data.results[0];
}

// Координаты - текущая погода
async function loadWeather(lat, lon) {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=weather_code,temperature_2m,wind_speed_10m,is_day`;
    const response = await fetch(url);
    const data = await response.json();
    return data.current;
}

// Включить погоду так, как будто пользователь нажал кнопку, но с реальным ветром
function applyWeather(name, windSpeed) {
    setActive('weatherButtons', document.querySelector(`#weatherButtons button[data-weather="${name}"]`));
    setWeather(name);
    target = { ...target, wind: Math.min(0.5, 0.05 + windSpeed / 100) };
}

async function updateFromCity(cityName) {
    statusEl.textContent = 'Загрузка...';
    try {
        const city = await findCity(cityName);
        if (!city) {
            statusEl.textContent = 'Город не найден';
            return;
        }
        const cur = await loadWeather(city.latitude, city.longitude);
        const name = codeToWeather(cur.weather_code);
        applyWeather(name, cur.wind_speed_10m);

        const time = cur.is_day ? 'day' : 'night';
        document.body.dataset.time = time;
        setActive('timeButtons', document.querySelector(`#timeButtons button[data-time="${time}"]`));

        statusEl.textContent = `${city.name}: ${Math.round(cur.temperature_2m)}°C, ${name}`;
        currentCity = cityName;
        localStorage.setItem('city', cityName);
    } catch (err) {
        statusEl.textContent = 'Нет связи с сервисом погоды';
        console.error(err);
    }
}

cityForm.addEventListener('submit', (e) => {
    e.preventDefault();                          // не перезагружать страницу
    const name = cityInput.value.trim();
    if (name) updateFromCity(name);
});

setInterval(() => {
    if (currentCity) updateFromCity(currentCity);
}, REFRESH_MS);

if (currentCity) {
    cityInput.value = currentCity;
    updateFromCity(currentCity);
}

// ---------- Фон: плавная смена фото ----------
// Два слоя с фото лежат друг на друге. Новое фото загружается в скрытый слой,
// потом слои меняются местами, а CSS плавно переключает прозрачность.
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

// Хранилище своих сцен (IndexedDB)

function withStore(mode, action) {
    return new Promise((resolve, reject) => {
        const open = indexedDB.open('wallpaper-db', 1);
        open.onupgradeneeded = () => open.result.createObjectStore('scenes', { keyPath: 'id' });
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
            const db = open.result;
            const tx = db.transaction('scenes', mode);
            const request = action(tx.objectStore('scenes'));
            tx.oncomplete = () => { db.close(); resolve(request.result); };
            tx.onerror = () => reject(tx.error);
        };
    });
}
const saveUserScene   = (record) => withStore('readwrite', (store) => store.put(record));
const loadUserScenes  = ()       => withStore('readonly',  (store) => store.getAll());
const deleteUserScene = (id)     => withStore('readwrite', (store) => store.delete(id));

// Сцены
const sceneButtons = document.getElementById('sceneButtons');
const deleteBtn = document.getElementById('deleteScene');
let currentSceneId = null;

function addSceneButton(id) {
    const btn = document.createElement('button');
    btn.textContent = SCENES[id].title;
    btn.dataset.scene = id;
    sceneButtons.appendChild(btn);
}

function setScene(id) {
    const s = SCENES[id];
    if (!s) return;
    scene = s;
    currentSceneId = id;
    localStorage.setItem('scene', id);
    showPhoto(s.photo);
    deleteBtn.hidden = !s.user;                    // удалять можно только свои сцены
    const btn = sceneButtons.querySelector(`button[data-scene="${id}"]`);
    if (btn) setActive('sceneButtons', btn);
}

//
function registerUserScene(record) {
    SCENES[record.id] = {
        title: record.title,
        photo: URL.createObjectURL(record.blob),   // временный адрес на файл в памяти
        mult: { rain: 1, snow: 1, fog: 1, cloud: 1 },
        user: true
    };
    addSceneButton(record.id);
}

sceneButtons.addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (btn) setScene(btn.dataset.scene);
});

document.getElementById('photo').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const record = {
        id: 'user-' + Date.now(),
        title: file.name.replace(/\.[^.]+$/, '').slice(0, 18),
        blob: file
    };
    try {
        await saveUserScene(record);
    } catch (err) {
        console.error(err);
        statusEl.textContent = 'Не удалось сохранить фото: сцена доступна только до перезагрузки';
    }
    registerUserScene(record);
    setScene(record.id);
    e.target.value = '';                           // чтобы можно было выбрать тот же файл ещё раз
});

deleteBtn.addEventListener('click', async () => {
    const s = SCENES[currentSceneId];
    if (!s || !s.user) return;
    const id = currentSceneId;
    await deleteUserScene(id);
    URL.revokeObjectURL(s.photo);
    sceneButtons.querySelector(`button[data-scene="${id}"]`).remove();
    delete SCENES[id];
    setScene('city');
});

async function initScenes() {
    for (const id in SCENES) addSceneButton(id);   // встроенные сцены
    try {
        const saved = await loadUserScenes();      // своё из прошлых запусков
        saved.forEach(registerUserScene);
    } catch (err) {
        console.warn('Не удалось загрузить свои сцены:', err);
    }
    const savedId = localStorage.getItem('scene');
    setScene(SCENES[savedId] ? savedId : 'city');
}
initScenes();
