window.MELLDRIVE_MODELS_KEY = 'melldrive_fleet_models_v3';
window.MELLDRIVE_USED_PROMOS_KEY = 'melldrive_used_promos_v1';

window.getAccountUsedPromos = function(email) {
    const normEmail = String(email || '').trim().toLowerCase();
    if (!normEmail) return [];
    const used = new Set();

    try {
        const rawMap = JSON.parse(localStorage.getItem(window.MELLDRIVE_USED_PROMOS_KEY) || '{}');
        if (rawMap && Array.isArray(rawMap[normEmail])) {
            rawMap[normEmail].forEach(c => {
                const code = String(c || '').trim().toUpperCase();
                if (code) used.add(code);
            });
        }
    } catch (e) {}

    try {
        const db = JSON.parse(localStorage.getItem('melldrive_accounts_db_v1') || '[]');
        if (Array.isArray(db)) {
            const acc = db.find(u => u && u.email && u.email.toLowerCase() === normEmail);
            if (acc && Array.isArray(acc.usedPromos)) {
                acc.usedPromos.forEach(c => {
                    const code = String(c || '').trim().toUpperCase();
                    if (code) used.add(code);
                });
            }
        }
    } catch (e) {}

    try {
        const bookings = JSON.parse(localStorage.getItem('melldrive_bookings_v1') || '[]');
        if (Array.isArray(bookings)) {
            bookings.forEach(b => {
                if (b && b.driverEmail && b.driverEmail.toLowerCase() === normEmail && b.promoCode) {
                    const code = String(b.promoCode).trim().toUpperCase();
                    if (code) used.add(code);
                }
            });
        }
    } catch (e) {}

    return Array.from(used);
};

window.hasAccountUsedPromo = function(email, promoCode) {
    const code = String(promoCode || '').trim().toUpperCase();
    if (!code) return false;
    return window.getAccountUsedPromos(email).includes(code);
};

window.markAccountPromoUsed = function(email, promoCode) {
    const normEmail = String(email || '').trim().toLowerCase();
    const code = String(promoCode || '').trim().toUpperCase();
    if (!normEmail || !code) return;

    try {
        const rawMap = JSON.parse(localStorage.getItem(window.MELLDRIVE_USED_PROMOS_KEY) || '{}');
        const mapObj = (rawMap && typeof rawMap === 'object' && !Array.isArray(rawMap)) ? rawMap : {};
        const list = Array.isArray(mapObj[normEmail]) ? mapObj[normEmail].map(x => String(x).toUpperCase()) : [];
        if (!list.includes(code)) list.push(code);
        mapObj[normEmail] = list;
        localStorage.setItem(window.MELLDRIVE_USED_PROMOS_KEY, JSON.stringify(mapObj));
    } catch (e) {}

    try {
        const db = JSON.parse(localStorage.getItem('melldrive_accounts_db_v1') || '[]');
        if (Array.isArray(db)) {
            const idx = db.findIndex(u => u && u.email && u.email.toLowerCase() === normEmail);
            if (idx !== -1) {
                const accPromos = Array.isArray(db[idx].usedPromos) ? db[idx].usedPromos.map(x => String(x).toUpperCase()) : [];
                if (!accPromos.includes(code)) accPromos.push(code);
                db[idx].usedPromos = accPromos;
                localStorage.setItem('melldrive_accounts_db_v1', JSON.stringify(db));
            }
        }
    } catch (e) {}
};
window.MELLDRIVE_CAR_LOCATIONS_KEY = 'melldrive_car_locations_v1';

window.getSavedCarLocations = function() {
    try {
        const raw = localStorage.getItem(window.MELLDRIVE_CAR_LOCATIONS_KEY);
        const parsed = raw ? JSON.parse(raw) : {};
        return (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) ? parsed : {};
    } catch (e) {
        return {};
    }
};

window.saveCarLocation = function(plate, loc) {
    const norm = window.normalizePlate(plate);
    if (!norm || !loc) return;
    const all = window.getSavedCarLocations();
    all[norm] = loc;
    localStorage.setItem(window.MELLDRIVE_CAR_LOCATIONS_KEY, JSON.stringify(all));
};

window.calcGeoDistanceKm = function(lat1, lng1, lat2, lng2) {
    const toRad = deg => (Number(deg) * Math.PI) / 180;
    const R = 6371;
    const dLat = toRad(Number(lat2) - Number(lat1));
    const dLng = toRad(Number(lng2) - Number(lng1));
    const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
        Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

window.offsetGeoCoordsKm = function(lat, lng, distKm, bearingRad) {
    const R = 6371;
    const dLat = (distKm / R) * Math.cos(bearingRad);
    const dLng = (distKm / (R * Math.cos((Number(lat) * Math.PI) / 180))) * Math.sin(bearingRad);
    return {
        lat: Number((Number(lat) + (dLat * 180) / Math.PI).toFixed(6)),
        lng: Number((Number(lng) + (dLng * 180) / Math.PI).toFixed(6))
    };
};

window.assignRealisticTripLocation = function(plate, startLoc, tripMinutes) {
    const zones = window.MELLDRIVE_ZONE_POINTS || [];
    if (!zones.length) return null;

    const mins = Math.max(0.5, Number(tripMinutes) || 1);
    const originZone = (startLoc && startLoc.zoneId)
        ? (zones.find(z => z.id === startLoc.zoneId) || zones[0])
        : zones[0];
    const originLat = (startLoc && startLoc.lat != null) ? Number(startLoc.lat) : originZone.lat;
    const originLng = (startLoc && startLoc.lng != null) ? Number(startLoc.lng) : originZone.lng;
    const originAddr = String((startLoc && startLoc.address) || '').trim();

    // Реалистичная средняя скорость в городе и на трассе + минимальный сдвиг на соседнюю улицу при завершении поездки
    let avgSpeedKmh = 46;
    if (mins > 60) avgSpeedKmh = 64;
    else if (mins > 20) avgSpeedKmh = 54;
    else if (mins > 8) avgSpeedKmh = 48;

    const maxRoadKm = avgSpeedKmh * (mins / 60);
    const minReachKm = mins >= 1 ? 1.65 : 0.85;
    const maxCrowKm = Math.max(minReachKm, maxRoadKm / 1.2);

    const sameCityCandidates = [];
    const otherZoneCandidates = [];

    zones.forEach(z => {
        z.spots.forEach(s => {
            const distKm = window.calcGeoDistanceKm(originLat, originLng, s.lat, s.lng);
            if (distKm <= maxCrowKm) {
                const item = { zone: z, spot: s, distKm };
                if (z.id === originZone.id) {
                    sameCityCandidates.push(item);
                } else {
                    otherZoneCandidates.push(item);
                }
            }
        });
    });

    // ~55% поездок проходят внутри исходного города, ~45% — в соседние достижимые районы
    const stayInSameCity = !otherZoneCandidates.length || Math.random() < 0.55;
    let pool = stayInSameCity ? sameCityCandidates : otherZoneCandidates;

    if (!pool.length) {
        pool = originZone.spots.map(s => ({
            zone: originZone,
            spot: s,
            distKm: window.calcGeoDistanceKm(originLat, originLng, s.lat, s.lng)
        }));
    }

    // Исключаем точную улицу старта, чтобы машина реально переехала на другую улицу/парковку
    const differentSpotPool = pool.filter(c => c.spot.addr !== originAddr && c.distKm >= 0.45);
    const activePool = differentSpotPool.length ? differentSpotPool : pool;

    const weights = activePool.map(c => stayInSameCity ? 1 : (1 / (0.5 + c.distKm * 0.1)));
    const totalWeight = weights.reduce((acc, w) => acc + w, 0);
    let rnd = Math.random() * totalWeight;
    let chosen = activePool[0];
    for (let i = 0; i < activePool.length; i++) {
        rnd -= weights[i];
        if (rnd <= 0) {
            chosen = activePool[i];
            break;
        }
    }

    // Сдвигаем координаты на 350-900 м от точки парковки и гарантируем минимум 750 м от точки старта
    let finalCoords = window.offsetGeoCoordsKm(chosen.spot.lat, chosen.spot.lng, 0.35 + Math.random() * 0.55, Math.random() * Math.PI * 2);
    if (window.calcGeoDistanceKm(originLat, originLng, finalCoords.lat, finalCoords.lng) < 0.75) {
        finalCoords = window.offsetGeoCoordsKm(originLat, originLng, 0.85 + Math.random() * 0.75, Math.random() * Math.PI * 2);
    }

    const finalLocation = {
        zoneId: chosen.zone.id,
        zoneTitle: chosen.zone.title,
        zoneBadge: chosen.zone.badge,
        address: chosen.spot.addr,
        lat: finalCoords.lat,
        lng: finalCoords.lng
    };
    window.saveCarLocation(plate, finalLocation);
    return finalLocation;
};

window.assignRandomRegionLocation = function(plate, prevLat, prevLng) {
    return window.assignRealisticTripLocation(plate, { lat: prevLat, lng: prevLng }, 30);
};

window.MELLDRIVE_DEFAULT_MODELS = [
    {
        modelId: 'priora',
        name: 'Lada Priora',
        category: 'Эконом',
        specs: 'МКПП • 1.6 л • Кондиционер',
        mileage: '64 200 км',
        hp: '98 л.с.',
        year: '2016 г.',
        drive: 'Передний',
        priceMin: 9,
        priceHour: 500,
        priceDay: 10000,
        img: 'assets/img/cars/priora.jpg',
        plates: ['А101МР77', 'В102МР77', 'Е103МР190']
    },
    {
        modelId: 'vaz-2107',
        name: 'ВАЗ 2107',
        category: 'Эконом',
        specs: 'МКПП • 1.6 л • Карбюратор / Классика',
        mileage: '89 500 км',
        hp: '75 л.с.',
        year: '2011 г.',
        drive: 'Задний',
        priceMin: 6,
        priceHour: 300,
        priceDay: 7000,
        img: 'assets/img/cars/2107.jpg',
        plates: ['К207ТТ77', 'М208ТТ190', 'Н209ТТ777']
    },
    {
        modelId: 'vaz-2114',
        name: 'ВАЗ 2114',
        category: 'Эконом',
        specs: 'МКПП • 1.6 л • Бортовой компьютер',
        mileage: '78 400 км',
        hp: '81 л.с.',
        year: '2013 г.',
        drive: 'Передний',
        priceMin: 8,
        priceHour: 400,
        priceDay: 11000,
        img: 'assets/img/cars/2114.jpg',
        plates: ['О214АА77', 'Р215АА190', 'С216АА777']
    },
    {
        modelId: 'granta-sport',
        name: 'Lada Granta Sport',
        category: 'Эконом',
        specs: 'МКПП • 1.6 л • Спорт-подвеска',
        mileage: '41 800 км',
        hp: '118 л.с.',
        year: '2019 г.',
        drive: 'Передний',
        priceMin: 9,
        priceHour: 500,
        priceDay: 10000,
        img: 'assets/img/cars/granta-sport.jpg',
        plates: ['Т301СТ77', 'У302СТ190', 'Х303СТ777']
    },
    {
        modelId: 'rapid',
        name: 'Skoda Rapid',
        category: 'Комфорт',
        specs: 'АКПП • 1.6 MPI • Климат-контроль',
        mileage: '36 900 км',
        hp: '110 л.с.',
        year: '2021 г.',
        drive: 'Передний',
        priceMin: 12,
        priceHour: 600,
        priceDay: 16000,
        img: 'assets/img/cars/rapid.jpg',
        plates: ['А401КМ77', 'В402КМ190', 'Е403КМ777']
    },
    {
        modelId: 'solaris',
        name: 'Hyundai Solaris',
        category: 'Комфорт',
        specs: 'АКПП • 1.6 л • Подогрев сидений и руля',
        mileage: '32 400 км',
        hp: '123 л.с.',
        year: '2022 г.',
        drive: 'Передний',
        priceMin: 13,
        priceHour: 700,
        priceDay: 18000,
        img: 'assets/img/cars/solaris.jpg',
        plates: ['К411КМ77', 'М412КМ190', 'Н413КМ777']
    },
    {
        modelId: 'haval-jolion',
        name: 'Haval Jolion',
        category: 'Комфорт',
        specs: 'Робот DCT • 1.5 Turbo • Камеры 360°',
        mileage: '19 600 км',
        hp: '143 л.с.',
        year: '2023 г.',
        drive: 'Передний',
        priceMin: 12,
        priceHour: 600,
        priceDay: 16000,
        img: 'assets/img/cars/haval-jolion.jpg',
        plates: ['О421КМ77', 'Р422КМ190', 'С423КМ777']
    },
    {
        modelId: 'omoda-c5',
        name: 'Omoda C5',
        category: 'Комфорт',
        specs: 'Вариатор CVT • 1.5 Turbo • Панорама и CarPlay',
        mileage: '15 200 км',
        hp: '147 л.с.',
        year: '2024 г.',
        drive: 'Передний',
        priceMin: 12,
        priceHour: 600,
        priceDay: 16000,
        img: 'assets/img/cars/omoda-c5.jpg',
        plates: ['Т431КМ77', 'У432КМ190', 'Х433КМ777']
    },
    {
        modelId: 'geely-coolray',
        name: 'Geely Coolray',
        category: 'Комфорт',
        specs: 'Робот 7DCT • 1.5 Turbo • Спорт-режим',
        mileage: '21 700 км',
        hp: '150 л.с.',
        year: '2023 г.',
        drive: 'Передний',
        priceMin: 11,
        priceHour: 550,
        priceDay: 15000,
        img: 'assets/img/cars/geely-coolray.jpg',
        plates: ['А441КМ77', 'В442КМ190', 'Е443КМ777']
    },
    {
        modelId: 'audi-rs7',
        name: 'Audi RS7',
        category: 'Суприм',
        specs: 'АКПП Tiptronic • 4.0 V8 Biturbo • Пневмоподвеска',
        mileage: '12 800 км',
        hp: '600 л.с.',
        year: '2023 г.',
        drive: 'Полный (Quattro)',
        priceMin: 40,
        priceHour: 2200,
        priceDay: 55000,
        img: 'assets/img/cars/audi-rs7.jpg',
        plates: ['А701СУ77', 'В702СУ190', 'Е703СУ777']
    },
    {
        modelId: 'bmw-m8',
        name: 'BMW M8',
        category: 'Суприм',
        specs: 'АКПП M Steptronic • 4.4 V8 TwinTurbo • Карбон-пакет',
        mileage: '11 400 км',
        hp: '625 л.с.',
        year: '2023 г.',
        drive: 'Полный (M xDrive)',
        priceMin: 40,
        priceHour: 2200,
        priceDay: 55000,
        img: 'assets/img/cars/bmw-m8.jpg',
        plates: ['К801СУ77', 'М802СУ190', 'Н803СУ777']
    },
    {
        modelId: 'porsche-911-turbo-s',
        name: 'Porsche 911 Turbo S',
        category: 'Суприм',
        specs: 'PDK 8-ст. • 3.8 Boxer TwinTurbo • 0–100 за 2.7 с',
        mileage: '8 900 км',
        hp: '650 л.с.',
        year: '2024 г.',
        drive: 'Полный (AWD)',
        priceMin: 45,
        priceHour: 2600,
        priceDay: 60000,
        img: 'assets/img/cars/porsche-911.jpg',
        plates: ['О911СУ77', 'Р912СУ190', 'С913СУ777']
    },
    {
        modelId: 'mercedes-e63-amg',
        name: 'Mercedes E63 AMG',
        category: 'Суприм',
        specs: 'AMG Speedshift • 4.0 V8 Biturbo • Режим Drift',
        mileage: '14 500 км',
        hp: '612 л.с.',
        year: '2022 г.',
        drive: 'Полный (4MATIC+)',
        priceMin: 35,
        priceHour: 2000,
        priceDay: 50000,
        img: 'assets/img/cars/mercedes-e63.jpg',
        plates: ['Т631СУ77', 'У632СУ190', 'Х633СУ777']
    }
];

window.MELLDRIVE_ZONE_POINTS = [
    { id: 'center', region: 'moscow', lat: 55.7558, lng: 37.6173, zoom: 12, badge: 'Москва • Зелёная зона', title: 'Центр и ТТК', parking: 'Бесплатно на городских парковках в пределах МКАД', desc: 'Высокая плотность авто Эконом, Комфорт и Суприм. Подача за 5–8 минут.', spots: [
        { lat: 55.7580, lng: 37.6190, addr: 'Тверская ул., 7' },
        { lat: 55.7512, lng: 37.6285, addr: 'ул. Варварка, 14' },
        { lat: 55.7645, lng: 37.6052, addr: 'Пушкинская пл., 2' },
        { lat: 55.7448, lng: 37.6015, addr: 'Пречистенская наб., 17' },
        { lat: 55.7535, lng: 37.6510, addr: 'Таганская пл., 86' }
    ]},
    { id: 'north', region: 'moscow', lat: 55.8290, lng: 37.6330, zoom: 13, badge: 'Москва • САО / СВАО', title: 'Север и ВДНХ', parking: 'Разрешено в зелёной зоне Москвы', desc: 'Удобный выезд на проспект Мира, Дмитровское и Ярославское шоссе.', spots: [
        { lat: 55.8263, lng: 37.6377, addr: 'пр-т Мира, 119 (ВДНХ)' },
        { lat: 55.8395, lng: 37.6540, addr: 'ул. Бажова, 18' },
        { lat: 55.8180, lng: 37.6115, addr: 'ул. Академика Королёва, 12' },
        { lat: 55.8462, lng: 37.6388, addr: 'Сельскохозяйственная ул., 16' },
        { lat: 55.8125, lng: 37.6420, addr: 'пр-т Мира, 95' }
    ]},
    { id: 'city', region: 'moscow', lat: 55.7495, lng: 37.5371, zoom: 13, badge: 'Москва • ЗАО', title: 'Москва-Сити и Кутузовский', parking: 'Спецзоны и городские парковки', desc: 'Модели Суприм и Комфорт для деловых и скоростных поездок по западу Москвы.', spots: [
        { lat: 55.7495, lng: 37.5371, addr: 'Пресненская наб., 8с1' },
        { lat: 55.7418, lng: 37.5315, addr: 'Кутузовский пр-т, 32' },
        { lat: 55.7560, lng: 37.5540, addr: 'Краснопресненская наб., 14' },
        { lat: 55.7365, lng: 37.5150, addr: 'ул. Барклая, 6' },
        { lat: 55.7520, lng: 37.5230, addr: 'Шмитовский пр-д, 39' }
    ]},
    { id: 'korolev', region: 'mo', lat: 55.9209, lng: 37.8545, zoom: 13, badge: 'Подмосковье • Северо-Восток', title: 'Королёв', parking: 'Разрешено в границах зоны МО', desc: 'Работа по Ярославскому направлению с быстрым выездом на МКАД.', spots: [
        { lat: 55.9225, lng: 37.8540, addr: 'пр-т Королёва, 5Д' },
        { lat: 55.9158, lng: 37.8265, addr: 'Пионерская ул., 15' },
        { lat: 55.9280, lng: 37.8690, addr: 'пр-т Космонавтов, 27Б' },
        { lat: 55.9120, lng: 37.8480, addr: 'ул. Исаева, 7' },
        { lat: 55.9315, lng: 37.8390, addr: 'ул. Горького, 12' }
    ]},
    { id: 'mytishchi', region: 'mo', lat: 55.9105, lng: 37.7364, zoom: 13, badge: 'Подмосковье • Северо-Восток', title: 'Мытищи', parking: 'Разрешено в границах зоны МО', desc: 'Зона обслуживания у ж/д и выезда на Осташковское и Ярославское шоссе.', spots: [
        { lat: 55.9142, lng: 37.7610, addr: 'Шараповский пр-д, вл2' },
        { lat: 55.9085, lng: 37.7345, addr: 'Новомытищинский пр-т, 41' },
        { lat: 55.9210, lng: 37.7490, addr: 'Олимпийский пр-т, 10' },
        { lat: 55.8995, lng: 37.7215, addr: 'ул. Сукромка, 7' },
        { lat: 55.9165, lng: 37.7220, addr: 'ул. Мира, 30' }
    ]},
    { id: 'khimki', region: 'mo', lat: 55.8970, lng: 37.4297, zoom: 13, badge: 'Подмосковье • Северо-Запад', title: 'Химки', parking: 'Разрешено в границах зоны МО', desc: 'Ленинградское направление и подъезд к северному кластеру области.', spots: [
        { lat: 55.8935, lng: 37.4455, addr: 'Ленинградское ш., вл5' },
        { lat: 55.9012, lng: 37.4240, addr: 'Юбилейный пр-т, 36' },
        { lat: 55.8875, lng: 37.4320, addr: 'ул. Маяковского, 13' },
        { lat: 55.9080, lng: 37.4110, addr: 'Молодёжная ул., 50' },
        { lat: 55.8950, lng: 37.4560, addr: 'ул. Гоголя, 9' }
    ]},
    { id: 'odintsovo', region: 'mo', lat: 55.6789, lng: 37.2639, zoom: 13, badge: 'Подмосковье • Запад', title: 'Одинцово', parking: 'Разрешено в границах зоны МО', desc: 'Западное направление: Можайское и Минское шоссе, выезд на МКАД.', spots: [
        { lat: 55.6730, lng: 37.2810, addr: 'Можайское ш., 71' },
        { lat: 55.6825, lng: 37.2620, addr: 'ул. Маршала Жукова, 28' },
        { lat: 55.6775, lng: 37.2485, addr: 'ул. Говорова, 163' },
        { lat: 55.6890, lng: 37.2740, addr: 'бул. Любы Новосёловой, 18' },
        { lat: 55.6695, lng: 37.2650, addr: 'Вокзальная ул., 4' }
    ]},
    { id: 'vidnoe', region: 'mo', lat: 55.5535, lng: 37.7016, zoom: 13, badge: 'Подмосковье • Юг', title: 'Видное', parking: 'Разрешено в границах зоны МО', desc: 'Южное направление с удобным выездом на МКАД и трассу М-4.', spots: [
        { lat: 55.5555, lng: 37.7080, addr: 'Советский пр-д, 4' },
        { lat: 55.5480, lng: 37.6940, addr: 'Олимпийская ул., 6' },
        { lat: 55.5605, lng: 37.7160, addr: 'Берёзовая ул., 9' },
        { lat: 55.5440, lng: 37.7115, addr: 'Завидная ул., 12' }
    ]}
];

window.escapeHtml = function(val) {
    return String(val == null ? '' : val)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
};

window.normalizePlate = function(plate) {
    const map = {
        A: 'А', B: 'В', E: 'Е', K: 'К', M: 'М', H: 'Н',
        O: 'О', P: 'Р', C: 'С', T: 'Т', Y: 'У', X: 'Х',
        'П': 'Т'
    };
    return String(plate || '')
        .trim()
        .toUpperCase()
        .replace(/[\s\-]+/g, '')
        .replace(/[ABEKMHOPCTYXП]/g, ch => map[ch] || ch);
};

window.renderRuPlate = function(plate, large) {
    const clean = window.normalizePlate(plate || 'А101МР77');
    const m = clean.match(/^([АВЕКМНОРСТУХ])(\d{3})([АВЕКМНОРСТУХ]{2})(\d{2,3})$/);
    const cls = large ? 'ru-plate ru-plate--lg' : 'ru-plate';
    if (!m) {
        return `<span class="${cls}"><span class="ru-plate__main">${window.escapeHtml(clean)}</span></span>`;
    }
    return `<span class="${cls}" title="Госномер ${window.escapeHtml(clean)}"><span class="ru-plate__main">${m[1]} <b>${m[2]}</b> ${m[3]}</span><span class="ru-plate__reg"><span>${m[4]}</span><span class="ru-plate__rus-row">RUS<span class="ru-plate__flag"></span></span></span></span>`;
};

window.getMellModels = function() {
    const defaultsById = new Map(window.MELLDRIVE_DEFAULT_MODELS.map(d => [d.modelId, d]));
    try {
        const raw = localStorage.getItem(window.MELLDRIVE_MODELS_KEY);
        if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed) && parsed.length) {
                return parsed.map(m => {
                    const def = defaultsById.get(m.modelId) || {};
                    return {
                        ...def,
                        ...m,
                        mileage: m.mileage || def.mileage || '25 000 км',
                        hp: m.hp || def.hp || '120 л.с.',
                        year: m.year || def.year || '2022 г.',
                        drive: m.drive || def.drive || 'Передний',
                        plates: Array.isArray(m.plates) ? m.plates.map(p => window.normalizePlate(p)) : ['А101МР77']
                    };
                });
            }
        }
    } catch (e) {}
    return window.MELLDRIVE_DEFAULT_MODELS.map(m => ({ ...m, plates: [...m.plates] }));
};

window.saveMellModels = function(models) {
    localStorage.setItem(window.MELLDRIVE_MODELS_KEY, JSON.stringify(models));
};

window.resetMellModels = function() {
    localStorage.removeItem(window.MELLDRIVE_CAR_LOCATIONS_KEY);
    const fresh = window.MELLDRIVE_DEFAULT_MODELS.map(m => ({ ...m, plates: [...m.plates] }));
    window.saveMellModels(fresh);
    return fresh;
};

window.MELLDRIVE_MODELS = window.getMellModels();

window.renderCarHoverOverlay = function(m) {
    const mileage = window.escapeHtml(m.mileage || '25 000 км');
    const hp = window.escapeHtml(m.hp || '120 л.с.');
    const year = window.escapeHtml(m.year || '2022 г.');
    const drive = window.escapeHtml(m.drive || 'Передний');

    const cleanedParts = String(m.specs || '')
        .split('•')
        .map(s => s.replace(/\(\s*\d+\s*л\.с\.\s*\)/gi, '').trim())
        .filter(part => {
            if (!part) return false;
            const low = part.toLowerCase();
            if (/^\d+\s*л\.с\.?$/i.test(low)) return false;
            if (/^(передний|задний|полный)(\s+привод)?$/i.test(low)) return false;
            if (/^(quattro|m\s*xdrive|4matic\+?)$/i.test(low)) return false;
            return true;
        });

    const specs = window.escapeHtml(cleanedParts.join(' • '));

    return `
        <div class="car-hover-specs" aria-hidden="true">
            ${specs ? `<div class="car-hover-specs__top">${specs}</div>` : ''}
            <div class="car-hover-specs__row">
                <span>${mileage}</span>
                <span>${hp}</span>
                <span>${year}</span>
                <span>${drive}</span>
            </div>
        </div>
    `;
};

window.resolveCarImgPath = function(src, isSubPage) {
    if (!src) return isSubPage ? '../assets/img/cars/solaris.jpg' : 'assets/img/cars/solaris.jpg';
    if (/^(https?:|data:)/i.test(src)) return src;
    if (isSubPage) return src.startsWith('../') ? src : ('../' + src.replace(/^\/+/, ''));
    return src.replace(/^\.\.\//, '');
};

// Стабильные ID автомобилей: modelId + номер экземпляра (не сдвигаются при удалении/сортировке моделей)
window.buildMellFleetUnits = function(isSubPage) {
    const models = window.getMellModels();
    const zones = window.MELLDRIVE_ZONE_POINTS;
    const savedLocations = window.getSavedCarLocations();
    const units = [];
    let geoSeq = 0;

    models.forEach(m => {
        const plates = Array.isArray(m.plates) && m.plates.length ? m.plates : ['А101МР77'];
        plates.forEach((plate, copyIdx) => {
            const normPlate = window.normalizePlate(plate);
            const zone = zones[geoSeq % zones.length];
            const spotIdx = Math.floor(geoSeq / zones.length) % zone.spots.length;
            const spot = zone.spots[spotIdx];
            geoSeq++;

            const customLoc = savedLocations[normPlate];
            const loc = customLoc || {
                zoneId: zone.id,
                zoneTitle: zone.title,
                zoneBadge: zone.badge,
                address: spot.addr,
                lat: spot.lat,
                lng: spot.lng
            };

            units.push({
                id: `${m.modelId}-${copyIdx + 1}`,
                modelId: m.modelId,
                copyNumber: copyIdx + 1,
                plate: normPlate,
                name: m.name,
                category: m.category,
                specs: m.specs,
                mileage: m.mileage,
                hp: m.hp,
                year: m.year,
                drive: m.drive,
                priceMin: Number(m.priceMin),
                priceHour: Number(m.priceHour),
                priceDay: Number(m.priceDay),
                img: window.resolveCarImgPath(m.img, isSubPage),
                zoneId: loc.zoneId,
                zoneTitle: loc.zoneTitle,
                zoneBadge: loc.zoneBadge,
                address: loc.address,
                lat: loc.lat,
                lng: loc.lng
            });
        });
    });
    return units;
};

window.getActiveBookingForPlate = function(plate) {
    const target = window.normalizePlate(plate);
    if (!target) return null;
    try {
        const list = JSON.parse(localStorage.getItem('melldrive_bookings_v1') || '[]');
        if (!Array.isArray(list)) return null;
        return list.find(b => b && b.status === 'Активна' && window.normalizePlate(b.plate) === target) || null;
    } catch (e) {
        return null;
    }
};

window.getUserActiveBooking = function(email) {
    const target = String(email || '').trim().toLowerCase();
    if (!target) return null;
    try {
        const list = JSON.parse(localStorage.getItem('melldrive_bookings_v1') || '[]');
        if (!Array.isArray(list)) return null;
        return list.find(b => b && b.status === 'Активна' && b.driverEmail && b.driverEmail.toLowerCase() === target) || null;
    } catch (e) {
        return null;
    }
};

window.getVerifiedReviewsList = function() {
    try {
        const raw = localStorage.getItem('melldrive_reviews_v1');
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) return [];
        const clean = parsed.filter(r => r && r.bookingId && r.plate && r.carId != null);
        if (clean.length !== parsed.length) {
            localStorage.setItem('melldrive_reviews_v1', JSON.stringify(clean));
        }
        return clean;
    } catch (e) {
        return [];
    }
};

window.getCarReviews = function(carId, plate) {
    const normPlate = plate ? window.normalizePlate(plate) : '';
    return window.getVerifiedReviewsList().filter(r =>
        r.status === 'Опубликован' &&
        (String(r.carId) === String(carId) || (normPlate && window.normalizePlate(r.plate) === normPlate))
    );
};

window.getCarRatingStats = function(carId, plate) {
    const matched = window.getCarReviews(carId, plate);
    if (!matched.length) return { count: 0, avg: 0 };
    const sum = matched.reduce((acc, item) => acc + Math.min(5, Math.max(1, Number(item.rating) || 5)), 0);
    return { count: matched.length, avg: Number((sum / matched.length).toFixed(1)) };
};

window.getModelAggregateRatingStats = function(modelId) {
    const units = window.buildMellFleetUnits(false).filter(u => u.modelId === modelId);
    const validPlates = new Set(units.map(u => window.normalizePlate(u.plate)));
    const matched = window.getVerifiedReviewsList().filter(r =>
        r.status === 'Опубликован' &&
        validPlates.has(window.normalizePlate(r.plate))
    );
    if (!matched.length) return { count: 0, avg: 0 };
    const sum = matched.reduce((acc, item) => acc + Math.min(5, Math.max(1, Number(item.rating) || 5)), 0);
    return { count: matched.length, avg: Number((sum / matched.length).toFixed(1)) };
};

window.hasReviewForBooking = function(bookingId) {
    if (!bookingId) return false;
    return window.getVerifiedReviewsList().some(r => String(r.bookingId) === String(bookingId));
};

window.mellCarPlaceholder = function(imgEl, title, category) {
    if (!imgEl || imgEl.dataset.fallbackApplied) return;
    imgEl.dataset.fallbackApplied = '1';
    const safeTitle = window.escapeHtml(title);
    const safeCat = window.escapeHtml(String(category || '').toUpperCase());
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="450" viewBox="0 0 800 450" preserveAspectRatio="xMidYMid slice">
        <defs>
            <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stop-color="#1a1a28"/>
                <stop offset="100%" stop-color="#0d0d14"/>
            </linearGradient>
        </defs>
        <rect width="800" height="450" fill="url(#g)"/>
        <text x="400" y="195" fill="#eab308" font-family="Segoe UI, Arial, sans-serif" font-size="22" font-weight="700" text-anchor="middle">${safeCat} • MELLDRIVE</text>
        <text x="400" y="245" fill="#f4f4f8" font-family="Segoe UI, Arial, sans-serif" font-size="36" font-weight="800" text-anchor="middle">${safeTitle}</text>
        <text x="400" y="290" fill="#9ca3af" font-family="Segoe UI, Arial, sans-serif" font-size="16" text-anchor="middle">Фото ожидает загрузки в assets/img/cars/</text>
    </svg>`;
    imgEl.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
};

window.resolveBookingStartInfo = function(booking) {
    if (!booking) return { zoneId: '', zoneTitle: 'Москва', address: 'уточняется', lat: null, lng: null };
    const normPlate = window.normalizePlate(booking.plate);
    const saved = normPlate ? window.getSavedCarLocations()[normPlate] : null;
    const unit = normPlate ? (window.buildMellFleetUnits(false) || []).find(u => u.plate === normPlate) : null;
    const zones = window.MELLDRIVE_ZONE_POINTS || [];
    const zoneById = booking.startZoneId ? zones.find(z => z.id === booking.startZoneId) : null;

    const zoneId = booking.startZoneId || (saved && saved.zoneId) || (unit && unit.zoneId) || (zoneById && zoneById.id) || '';
    const zoneTitle = booking.startZoneTitle || (zoneById && zoneById.title) || (saved && saved.zoneTitle) || (unit && unit.zoneTitle) || 'Москва';
    const address = booking.startAddress || (saved && saved.address) || (unit && unit.address) || 'Городская парковка';
    const lat = booking.startLat != null ? Number(booking.startLat) : (saved ? Number(saved.lat) : (unit ? Number(unit.lat) : null));
    const lng = booking.startLng != null ? Number(booking.startLng) : (saved ? Number(saved.lng) : (unit ? Number(unit.lng) : null));

    return { zoneId, zoneTitle, address, lat, lng };
};

window.formatLocationPoint = function(zoneTitle, address) {
    const z = String(zoneTitle || '').trim();
    const a = String(address || '').trim();
    if (z && a) return `${z}, ${a}`;
    return z || a || 'Адрес не указан';
};

window.finalizeBookingRecord = function(booking, newStatus) {
    if (!booking) return booking;
    const wasActive = booking.status === 'Активна';
    const now = Date.now();
    const startMs = Number(booking.startedAtMs) || (now - 120000);
    const elapsedSec = Math.max(1, Math.floor((now - startMs) / 1000));

    if (booking.isMinuteTariff && wasActive && newStatus !== 'Активна') {
        const live = window.calcLiveMinuteBooking(booking, now);
        booking.endedAtMs = now;
        booking.endedAt = new Date(now).toLocaleString('ru-RU');
        booking.elapsedSeconds = live.elapsedSec;
        booking.billedMinutes = live.billedMinutes;
        booking.total = live.total;
        booking.tariff = `Поминутный (${live.billedMinutes} мин • ${live.formattedTime})`;
    }

    const rawPlate = booking.plate || booking.carPlate || '';
    if (wasActive && rawPlate) {
        booking.plate = window.normalizePlate(rawPlate);
        const startInfo = window.resolveBookingStartInfo(booking);
        booking.startZoneId = startInfo.zoneId;
        booking.startZoneTitle = startInfo.zoneTitle;
        booking.startAddress = startInfo.address;
        if (startInfo.lat != null) booking.startLat = startInfo.lat;
        if (startInfo.lng != null) booking.startLng = startInfo.lng;

        if (newStatus === 'Завершена') {
            let tripMinutes = elapsedSec / 60;
            if (!booking.isMinuteTariff && elapsedSec < 120) {
                const tStr = String(booking.tariff || '');
                const hMatch = tStr.match(/(\d+)\s*ч/i);
                if (hMatch) {
                    tripMinutes = Math.max(tripMinutes, Number(hMatch[1]) * 60);
                } else if (/суточ/i.test(tStr)) {
                    tripMinutes = Math.max(tripMinutes, 8 * 60);
                }
            }

            const endLoc = window.assignRealisticTripLocation(booking.plate, startInfo, tripMinutes);
            if (endLoc) {
                booking.endLat = endLoc.lat;
                booking.endLng = endLoc.lng;
                booking.endZoneId = endLoc.zoneId;
                booking.endZoneTitle = endLoc.zoneTitle;
                booking.endAddress = endLoc.address;
            }
        } else if (newStatus === 'Отменена') {
            booking.endZoneId = startInfo.zoneId;
            booking.endZoneTitle = startInfo.zoneTitle;
            booking.endAddress = startInfo.address;
        }
    }
    booking.status = newStatus;
    return booking;
};

// Автоматически фиксируем реальные стартовые координаты и адрес при создании любой новой брони
(function() {
    if (window.__mellBookingStartHooked) return;
    window.__mellBookingStartHooked = true;
    const origSetItem = localStorage.setItem.bind(localStorage);
    localStorage.setItem = function(key, val) {
        if (key === 'melldrive_bookings_v1' && typeof val === 'string') {
            try {
                const list = JSON.parse(val);
                if (Array.isArray(list)) {
                    let changed = false;
                    list.forEach(b => {
                        if (b && b.status === 'Активна' && (b.plate || b.carPlate) && !b.startAddress) {
                            b.plate = window.normalizePlate(b.plate || b.carPlate);
                            const info = window.resolveBookingStartInfo(b);
                            b.startZoneId = info.zoneId;
                            b.startZoneTitle = info.zoneTitle;
                            b.startAddress = info.address;
                            if (info.lat != null) b.startLat = info.lat;
                            if (info.lng != null) b.startLng = info.lng;
                            changed = true;
                        }
                    });
                    if (changed) {
                        val = JSON.stringify(list);
                    }
                }
            } catch (e) {}
        }
        origSetItem(key, val);
    };
})();

