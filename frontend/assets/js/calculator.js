window.MellCalculator = {
    formatDurationHms: function(totalSeconds) {
        const sec = Math.max(0, Math.floor(Number(totalSeconds) || 0));
        const h = Math.floor(sec / 3600);
        const m = Math.floor((sec % 3600) / 60);
        const s = sec % 60;
        const pad = n => String(n).padStart(2, '0');
        return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
    },

    applyPromo: function(amount, promoCode) {
        let sum = Number(amount) || 0;
        const code = String(promoCode || '').trim().toUpperCase();
        if (code === 'MELL10') sum = sum * 0.9;
        if (code === 'START300') sum = Math.max(0, sum - 300);
        return Math.round(sum);
    },

    calcBookingTotal: function(params) {
        const mode = params.mode || 'minute';
        const hours = Math.min(72, Math.max(1, parseInt(params.hours, 10) || 1));
        const extras = (params.casco ? 490 : 0) + (params.childSeat ? 250 : 0);
        let base = 0;

        if (mode === 'minute') {
            base = (Number(params.priceMin) || 0) + extras;
        } else if (mode === 'hours') {
            base = (Number(params.priceHour) || 0) * hours + extras;
        } else {
            base = (Number(params.priceDay) || 0) + extras;
        }

        let effectivePromo = params.promoCode;
        if (effectivePromo && typeof window.hasAccountUsedPromo === 'function') {
            try {
                const s = JSON.parse(localStorage.getItem('melldrive_active_session_v1') || 'null');
                if (s && s.email && window.hasAccountUsedPromo(s.email, effectivePromo)) {
                    effectivePromo = '';
                }
            } catch (e) {}
        }
        return this.applyPromo(base, effectivePromo);
    },

    calcLiveMinuteBooking: function(booking, nowMs) {
        if (!booking || !booking.isMinuteTariff) {
            return {
                isMinute: false,
                total: Number(booking && booking.total) || 0,
                elapsedSec: 0,
                billedMinutes: 0,
                formattedTime: ''
            };
        }

        const start = Number(booking.startedAtMs) || Date.now();
        const isFinished = booking.status !== 'Активна';
        const end = isFinished
            ? (Number(booking.endedAtMs) || start)
            : (Number(nowMs) || Date.now());

        const elapsedSec = Math.max(0, Math.floor((end - start) / 1000));
        // Минимум 1 минута, округление вверх до целой минуты
        const billedMinutes = isFinished && booking.billedMinutes
            ? Number(booking.billedMinutes)
            : Math.max(1, Math.ceil(elapsedSec / 60));

        const rateMin = Number(booking.priceMin) || 0;
        const extras = Number(booking.extrasCost) || 0;
        const rawTotal = billedMinutes * rateMin + extras;

        return {
            isMinute: true,
            total: this.applyPromo(rawTotal, booking.promoCode),
            elapsedSec,
            billedMinutes,
            formattedTime: this.formatDurationHms(elapsedSec)
        };
    }
};

window.formatDurationHms = function(sec) {
    return window.MellCalculator.formatDurationHms(sec);
};
window.calcLiveMinuteBooking = function(booking, nowMs) {
    return window.MellCalculator.calcLiveMinuteBooking(booking, nowMs);
};

