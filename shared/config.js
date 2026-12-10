// Общие данные для окна обоев и окна настроек

const WEATHER = {
    clear:   { title: 'Ясно',    wind: 0.1,  rain: 0,   snow: 0, fog: 0,    cloud: 0 },
    cloudy:  { title: 'Облачно', wind: 0.1,  rain: 0,   snow: 0, fog: 0.1,  cloud: 0.6 },
    rain:    { title: 'Дождь',   wind: 0.22, rain: 1,   snow: 0, fog: 0.15, cloud: 0.8 },
    snow:    { title: 'Снег',    wind: 0.1,  rain: 0,   snow: 1, fog: 0.2,  cloud: 0.55 },
    fog:     { title: 'Туман',   wind: 0.1,  rain: 0,   snow: 0, fog: 0.95, cloud: 0.5 },
    storm:   { title: 'Гроза',   wind: 0.5,  rain: 1,   snow: 0, fog: 0.2,  cloud: 1, lightning: true },
    drizzle: { title: 'Морось',  wind: 0.13, rain: 0.3, snow: 0, fog: 0.1,  cloud: 0.5 }
};

const SCENES = {
    city: {
        title: 'Город',
        photo: '../images/city_wp.jpg',
        mult: { rain: 1, snow: 1, fog: 1, cloud: 1 }
    },
    forest: {
        title: 'Лес',
        photo: '../images/forest_wp.jpg',
        mult: { rain: 0.9, snow: 1.2, fog: 1.3, cloud: 0.9 }
    }
};
