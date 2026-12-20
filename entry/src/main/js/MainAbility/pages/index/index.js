import fetch from '@system.fetch';
import watchFile from '@system.file';


function arcRow(distance) {
    const d = Math.min(205, Math.abs(distance));
    const y = 233 + (distance < 0 ? -d : d);
    const t = d / 205;
    const w = Math.round(402 - 244 * t * t);
    const h = Math.round(114 - 67 * t);
    const icon = Math.round(72 - 42 * t);
    return {
        visible: Math.abs(distance) <= 205,
        left: Math.round((466 - w) / 2) + 'px',
        top: Math.round(y - h / 2) + 'px',
        width: w + 'px',
        height: h + 'px',
        radius: Math.round(h / 2) + 'px',
        icon: icon + 'px',
        iconRadius: Math.round(icon / 2) + 'px',
        iconFont: Math.round(32 - 14 * t) + 'px',
        font: Math.round(36 - 18 * t) + 'px',
        label: (w - icon - 40) + 'px'
    };
}

export default {
    data: {
        pos: 1, dial: 0,
        c1: 'A', c2: '-', c3: '-', c4: '-',
        c5: '-', c6: '-', c7: '-', c8: '-',
        status: 'Toca una casilla y gira la corona',
        pairBusy: false,
        accessToken: '',
        sessionUntil: 0,
        showPair: true,
        showMenu: false,
        showList: true,
        showResult: false,
        resultTitle: '',
        crownActive: false,
        menuDial: 10,
        arcServer: arcRow(-116),
        arcEc2: arcRow(0),
        arcPm2: arcRow(116),
        arcOdoo: arcRow(232),
        arcLogs: arcRow(348),
    },

    pick1() { this.pick(1, this.c1); },
    pick2() { this.pick(2, this.c2); },
    pick3() { this.pick(3, this.c3); },
    pick4() { this.pick(4, this.c4); },
    pick5() { this.pick(5, this.c5); },
    pick6() { this.pick(6, this.c6); },
    pick7() { this.pick(7, this.c7); },
    pick8() { this.pick(8, this.c8); },

    pick(pos, current) {
        this.pos = pos;
        const index = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'.indexOf(current);
        this.dial = index < 0 ? 0 : index;
        if (index < 0) this.writeChar('A');
        this.setCrown(true);
    },

    onShow() {
        this.crownActive = true;
        this.syncCrown();
    },
    onHide() {
        this.crownActive = false;
        this.setMenuCrown(false);
        this.setCrown(false);
    },
    setMenuCrown(focus) {
        const list = this.$refs && this.$refs.menuList;
        if (list && typeof list.rotation === 'function') {
            list.rotation({ focus: focus });
        }
    },
    syncCrown() {
        const page = this;
        function applyFocus() {
            if (!page.crownActive) return;
            if (page.showPair) {
                page.setMenuCrown(false);
                page.setCrown(true);
            } else {
                page.setCrown(false);
                page.setMenuCrown(page.showMenu && page.showList);
            }
        }
        if (typeof setTimeout === 'function') setTimeout(applyFocus, 0);
        else applyFocus();
    },

    readServer() { this.openResult('/server', 'Servidor'); },
    readEc2() { this.openResult('/ec2/status', 'AWS EC2'); },
    readPm2() { this.openResult('/pm2', 'PM2'); },
    readOdooDate() { this.openResult('/odoo/db/fecha', 'Fecha Odoo'); },
    readLogs() { this.openResult('/logs?lines=15', 'Logs'); },

    openResult(path, title) {
        if (!this.showMenu || !this.accessToken || this.pairBusy || this.showResult) return;
        this.setMenuCrown(false);
        this.resultTitle = title;
        this.status = 'Consultando...';
        this.showList = false;
        this.showResult = true;
        this.readStatus(path);
    },
    moveArc(event) {
        if (!event || !this.showMenu || !this.showList) return;
        const raw = Number(event.value);
        if (!isFinite(raw)) return;
        const step = Math.max(0, Math.min(40, raw));
        if (step === this.menuDial) return;
        const offset = step * 11.6;
        this.arcServer = arcRow(-offset);
        this.arcEc2 = arcRow(116 - offset);
        this.arcPm2 = arcRow(232 - offset);
        this.arcOdoo = arcRow(348 - offset);
        this.arcLogs = arcRow(464 - offset);
        this.menuDial = step;
    },
    backToList() {
        this.showResult = false;
        this.showList = true;
        this.syncCrown();
    },

    setCrown(focus) {
        try {
            if (!this.$refs || !this.$refs.codeDial) return;
            const slider = this.$refs.codeDial;
            if (typeof slider.rotation === 'function') {
                slider.rotation({ focus: focus });
            }
        } catch (error) {
            // La barra táctil sigue disponible si no hay corona.
        }
    },

    changeChar(event) {
        if (!event || typeof event.value !== 'number') return;
        const n = Math.round(event.value);
        if (n < 0 || n > 35) return;
        this.writeChar('ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'.charAt(n));
    },

    writeChar(letter) {
        if (this.pos === 1) this.c1 = letter;
        else if (this.pos === 2) this.c2 = letter;
        else if (this.pos === 3) this.c3 = letter;
        else if (this.pos === 4) this.c4 = letter;
        else if (this.pos === 5) this.c5 = letter;
        else if (this.pos === 6) this.c6 = letter;
        else if (this.pos === 7) this.c7 = letter;
        else if (this.pos === 8) this.c8 = letter;
        this.status = 'Toca una casilla y gira la corona';
    },

    onInit() {
        if (!watchFile || typeof watchFile.readText !== 'function') return;
        const page = this;
        this.pairBusy = true;
        this.status = 'Buscando sesion...';

        try {
            watchFile.readText({
                uri: 'internal://app/watch_session.json',
                success: function (res) {
                    page.pairBusy = false;
                    let saved;
                    try { saved = JSON.parse(res.text); }
                    catch (error) { page.forgetSession(); return; }

                    if (!saved || typeof saved.token !== 'string' || !saved.token ||
                        typeof saved.until !== 'number' || !(saved.until > Date.now())) {
                        page.forgetSession();
                        return;
                    }

                    page.accessToken = saved.token;
                    page.sessionUntil = saved.until;
                    page.setCrown(false);
                    page.showPair = false;
                    page.showMenu = true;
                    page.status = 'Selecciona una consulta';
                },
                fail: function () {
                    page.pairBusy = false;
                    page.status = 'Toca una casilla y gira la corona';
                }
            });
        } catch (error) {
            this.pairBusy = false;
            this.status = 'Toca una casilla y gira la corona';
        }
    },

    saveSession(data) {
        const now = Date.now();
        let until = Date.parse(data.expiresAt);
        if (!isFinite(until) && Number(data.expiresIn) > 0) {
            until = now + Number(data.expiresIn) * 1000;
        }
        if (!(until > now)) return;
        this.sessionUntil = Math.min(until, now + 86400000);

        const page = this;
        if (!watchFile || typeof watchFile.writeText !== 'function') {
            this.status = 'La sesion no se pudo guardar';
            return;
        }
        try {
            watchFile.writeText({
                uri: 'internal://app/watch_session.json',
                text: JSON.stringify({ token: this.accessToken, until: this.sessionUntil }),
                append: false,
                fail: function () { page.status = 'La sesion no se pudo guardar'; }
            });
        } catch (error) {
            this.status = 'La sesion no se pudo guardar';
        }
    },

    forgetSession() {
        this.accessToken = '';
        this.sessionUntil = 0;
        this.showMenu = false;
        this.showPair = true;
        this.status = 'Vincula con un codigo nuevo';

        try {
            if (watchFile && typeof watchFile.delete === 'function') {
                watchFile.delete({ uri: 'internal://app/watch_session.json' });
            }
        } catch (error) {}
    },

    readStatus(path) {
        if (!this.accessToken || !this.showMenu || this.pairBusy) return;
        if (this.sessionUntil && Date.now() >= this.sessionUntil) {
            this.forgetSession();
            return;
        }
        this.pairBusy = true;
        this.status = 'Consultando...';
        const page = this;

        try {
            fetch.fetch({
                url: 'https://34.238.48.220/api/v1' + path,
                method: 'GET',
                header: { Authorization: 'Bearer ' + this.accessToken },
                success: function (res) {
                    page.pairBusy = false;
                    const http = Number(res.code);
                    if (http === 401) {
                        page.forgetSession();
                        return;
                    }

                    let body = res.data;
                    if (typeof body === 'string') {
                        try { body = JSON.parse(body); }
                        catch (error) { body = null; }
                    }

                    if (http === 200 && body && body.ok === true) {
                        page.status = body.message || 'Consulta correcta';
                    } else if (http === 403) {
                        page.status = 'Sin permiso para esta consulta';
                    } else if (http === 404) {
                        page.status = 'Ruta no disponible';
                    } else {
                        page.status = 'No se pudo consultar (HTTP ' + http + ')';
                    }
                },
                fail: function (data, errorCode) {
                    page.pairBusy = false;
                    page.status = 'Error de conexion: ' + errorCode;
                }
            });
        } catch (error) {
            this.pairBusy = false;
            this.status = 'No se pudo iniciar la conexion';
        }
    },

    accept() {
        if (this.pairBusy || this.accessToken) return;

        const code = this.c1 + this.c2 + this.c3 + this.c4 +
            this.c5 + this.c6 + this.c7 + this.c8;
        if (code.length !== 8 || code.indexOf('-') !== -1) {
            this.status = 'Completa las 8 casillas';
            return;
        }

        if (!fetch || typeof fetch.fetch !== 'function') {
            this.status = 'Prueba la conexion en el GT 5';
            return;
        }

        this.pairBusy = true;
        this.status = 'Validando codigo...';
        const page = this;

        try {
            fetch.fetch({
                url: 'https://34.238.48.220/api/v1/auth/pair',
                method: 'POST',
                header: { 'Content-Type': 'application/json' },
                data: JSON.stringify({
                    pairingCode: code,
                    deviceName: 'EusApp GT 5'
                }),
                success: function (res) {
                    page.pairBusy = false;
                    const http = Number(res.code);
                    let body = res.data;
                    if (typeof body === 'string') {
                        try { body = JSON.parse(body); }
                        catch (error) { body = null; }
                    }

                    if (http >= 200 && http < 300 && body && body.ok === true &&
                        body.data && typeof body.data.accessToken === 'string' &&
                        body.data.accessToken.length > 0) {
                        page.accessToken = body.data.accessToken;
                        page.c1 = '-'; page.c2 = '-'; page.c3 = '-'; page.c4 = '-';
                        page.c5 = '-'; page.c6 = '-'; page.c7 = '-'; page.c8 = '-';
                        page.setCrown(false);
                        page.showPair = false;
                        page.showMenu = true;
                        page.status = 'Selecciona una consulta';
                        page.saveSession(body.data);
                    } else if (http === 400 || http === 401 || http === 403 ||
                        http === 410 || http === 422) {
                        page.status = 'Codigo incorrecto o vencido';
                    } else if (http === 404) {
                        page.status = 'Ruta de vinculacion no encontrada';
                    } else if (http === 429) {
                        page.status = 'Espera antes de reintentar';
                    } else {
                        page.status = 'No se pudo vincular (HTTP ' + http + ')';
                    }
                },
                fail: function (data, errorCode) {
                    page.pairBusy = false;
                    page.status = 'Error de conexion: ' + errorCode;
                }
            });
        } catch (error) {
            this.pairBusy = false;
            this.status = 'No se pudo iniciar la conexion';
        }
    },


};