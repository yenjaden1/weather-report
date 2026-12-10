const sceneButtons = document.getElementById('sceneButtons');
const weatherButtons = document.getElementById('weatherButtons');
const timeButtons = document.getElementById('timeButtons');
const intensityInput = document.getElementById('intensity');
const cityInput = document.getElementById('cityInput');
const statusEl = document.getElementById('status');
const autoStartInput = document.getElementById('autoStart');

// Кнопки сцен и погоды создаются из shared/config.js
for (const id in SCENES) {
    sceneButtons.insertAdjacentHTML('beforeend', `<button data-scene="${id}">${SCENES[id].title}</button>`);
}
for (const id in WEATHER) {
    weatherButtons.insertAdjacentHTML('beforeend', `<button data-weather="${id}">${WEATHER[id].title}</button>`);
}

// Подсветить активную кнопку в группе
function setActive(group, attr, value) {
    group.querySelectorAll('button').forEach(b => {
        b.classList.toggle('active', b.dataset[attr] === value);
    });
}

// Показать состояние в интерфейсе
function render(state) {
    setActive(sceneButtons, 'scene', state.scene);
    setActive(weatherButtons, 'weather', state.weather);
    setActive(timeButtons, 'time', state.time);
    intensityInput.value = state.intensity;
    autoStartInput.checked = state.autoStart;
    if (document.activeElement !== cityInput && !cityInput.value) cityInput.value = state.city;

    if (state.status) statusEl.textContent = state.status;
    else if (state.temp !== null) statusEl.textContent = `${state.cityTitle}: ${state.temp}°C`;
    else statusEl.textContent = '';
}

sceneButtons.addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (btn) window.api.setState({ scene: btn.dataset.scene });
});

weatherButtons.addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (btn) window.api.setState({ weather: btn.dataset.weather, wind: null });
});

timeButtons.addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (btn) window.api.setState({ time: btn.dataset.time });
});

intensityInput.addEventListener('input', () => {
    window.api.setState({ intensity: parseFloat(intensityInput.value) });
});

autoStartInput.addEventListener('change', () => {
    window.api.setState({ autoStart: autoStartInput.checked });
});

document.getElementById('cityForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = cityInput.value.trim();
    if (name) window.api.setCity(name);
});

window.api.getState().then(render);
window.api.onState(render);
