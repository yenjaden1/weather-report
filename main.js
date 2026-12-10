const { app, BrowserWindow, Tray, Menu, screen, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');

// Состояние
const DEFAULT_STATE = {
    scene: 'city',
    weather: 'clear',
    time: 'day',
    intensity: 0.7,
    wind: null,
    city: '',
    cityTitle: '',
    temp: null,
    status: '',
    autoStart: false
};
const stateFile = path.join(app.getPath('userData'), 'state.json');

function loadState() {
    try {
        const saved = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
        return { ...DEFAULT_STATE, ...saved, status: '', wind: null };
    } catch {
        return { ...DEFAULT_STATE };
    }
}

let state = loadState();
let wallpaperWin = null;
let settingsWin = null;
let tray = null;

function updateState(patch) {
    for (const key of Object.keys(patch)) {
        if (!(key in DEFAULT_STATE)) delete patch[key];   // принимаем только известные поля
    }
    state = { ...state, ...patch };
    fs.writeFileSync(stateFile, JSON.stringify(state, null, 2));

    if ('autoStart' in patch) app.setLoginItemSettings({ openAtLogin: state.autoStart });

    for (const win of [wallpaperWin, settingsWin]) {
        if (win && !win.isDestroyed()) win.webContents.send('state', state);
    }
}

ipcMain.handle('get-state', () => state);
ipcMain.on('set-state', (event, patch) => updateState(patch));
ipcMain.on('set-city', (event, name) => refreshWeather(name));

// Окно обоев
function createWallpaperWindow() {
    const { x, y, width, height } = screen.getPrimaryDisplay().bounds;
    wallpaperWin = new BrowserWindow({
        x, y, width, height,
        type: 'desktop',
        frame: false,
        hasShadow: false,
        resizable: false,
        movable: false,
        focusable: false,
        skipTaskbar: true,
        enableLargerThanScreen: true,
        webPreferences: { preload: path.join(__dirname, 'preload.js') }
    });
    wallpaperWin.setIgnoreMouseEvents(true);
    wallpaperWin.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    wallpaperWin.loadFile(path.join(__dirname, 'wallpaper', 'index.html'));
}

function fitWallpaperToScreen() {
    if (wallpaperWin) wallpaperWin.setBounds(screen.getPrimaryDisplay().bounds);
}

// Окно настроек
function openSettings() {
    if (settingsWin) {
        settingsWin.show();
        settingsWin.focus();
        return;
    }
    app.dock?.show();
    settingsWin = new BrowserWindow({
        width: 560,
        height: 700,
        title: 'Живые обои',
        webPreferences: { preload: path.join(__dirname, 'preload.js') }
    });
    settingsWin.loadFile(path.join(__dirname, 'settings', 'index.html'));
    settingsWin.on('closed', () => {
        settingsWin = null;
        app.dock?.hide();
    });
    app.focus({ steal: true });
}

// Иконка в строке меню
function createTray() {
    tray = new Tray(path.join(__dirname, 'assets', 'trayTemplate.png'));
    tray.setToolTip('Живые обои');
    tray.setContextMenu(Menu.buildFromTemplate([
        { label: 'Настройки', click: openSettings },
        { type: 'separator' },
        { label: 'Выйти', click: () => app.quit() }
    ]));
}

// Реальная погода (Open-Meteo)
const REFRESH_MS = 15 * 60 * 1000;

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

async function findCity(name) {
    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=1&language=ru`;
    const data = await (await fetch(url)).json();
    if (!data.results || data.results.length === 0) return null;
    return data.results[0];
}

async function loadWeather(lat, lon) {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=weather_code,temperature_2m,wind_speed_10m,is_day`;
    const data = await (await fetch(url)).json();
    return data.current;
}

async function refreshWeather(cityName) {
    updateState({ status: 'Загрузка...' });
    try {
        const city = await findCity(cityName);
        if (!city) {
            updateState({ status: 'Город не найден' });
            return;
        }
        const cur = await loadWeather(city.latitude, city.longitude);
        updateState({
            city: cityName,
            cityTitle: city.name,
            temp: Math.round(cur.temperature_2m),
            weather: codeToWeather(cur.weather_code),
            wind: Math.min(0.5, 0.05 + cur.wind_speed_10m / 100),
            time: cur.is_day ? 'day' : 'night',
            status: ''
        });
    } catch (err) {
        console.error(err);
        updateState({ status: 'Нет связи с сервисом погоды' });
    }
}

// Запуск приложения
if (!app.requestSingleInstanceLock()) {
    app.quit();
} else {
    app.on('second-instance', openSettings);

    app.whenReady().then(() => {
        app.dock?.hide();
        createWallpaperWindow();
        createTray();
        screen.on('display-metrics-changed', fitWallpaperToScreen);

        if (state.city) refreshWeather(state.city);
        setInterval(() => {
            if (state.city) refreshWeather(state.city);
        }, REFRESH_MS);

        app.on('activate', openSettings);
    });

    // Приложение живёт в строке меню, окна можно закрывать
    app.on('window-all-closed', () => {});
}
