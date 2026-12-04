/* Dom App V2.1.2 - Loading fix */
(() => {
'use strict';

const $ = id => document.getElementById(id),
    root = new URL('./', document.currentScript.src),
    site = document.body.dataset.site,
    role = document.body.dataset.role,
    view = document.body.dataset.restoredView;

const lang = () => window.DORM_I18N?.language() || 'hr';
const L = (hr, en) => lang() === 'en' ? en : hr;

const el = (tag, cls, text) => {
    const a = document.createElement(tag);
    if (cls) a.className = cls;
    if (text !== undefined) a.textContent = String(text);
    return a;
};

const btn = (cls, text, fn) => {
    const b = el('button', cls, text);
    b.type = 'button';
    b.addEventListener('click', fn);
    return b;
};

const link = (cls, text, href) => {
    const a = el('a', cls, text);
    a.href = href;
    return a;
};

const put = (id, t) => {
    const a = $(id);
    if (a) a.textContent = t;
};

const sk = 'dom-app-v21-auth-session';
const roles = ['student', 'reception', 'admin'];

let client, account, user;
let serial = 0;
let ready = false;
let refreshing = false;
let renderId = 0;
let signingOut = false;

const app = $('restored-app');
const gate = $('restored-gate');

/* =====================================
   NETWORK TIMEOUT
===================================== */

const AUTH_TIMEOUT = 12000;
const DATA_TIMEOUT = 8000;

function timed(task, ms, onTimeout) {
    let timer;

    return Promise.race([
        Promise.resolve().then(task),
        new Promise((_, reject) => {
            timer = setTimeout(() => {
                if (onTimeout) onTimeout();

                reject(Object.assign(
                    new Error('REQUEST_TIMEOUT'),
                    { code: 'REQUEST_TIMEOUT' }
                ));
            }, Math.max(1, ms));
        })
    ]).finally(() => clearTimeout(timer));
}

function readRequest(makeRequest) {
    const abort = new AbortController();

    return timed(() => {
        const q = makeRequest();

        return typeof q.abortSignal === 'function'
            ? q.abortSignal(abort.signal)
            : q;
    }, DATA_TIMEOUT, () => abort.abort());
}

/* =====================================
   AUTHENTICATION
===================================== */

function hide() {
    ready = false;
    app.hidden = true;
    gate.hidden = false;
}

function show() {
    gate.hidden = true;
    app.hidden = false;
    ready = true;
}

function gateMsg(hr, en, retry = false) {
    put('restored-gate-msg', L(hr, en));
    $('restored-retry').hidden = !retry;
}

function login(reason = '') {
    hide();

    const u = new URL('index.html', root);

    if (reason) {
        u.searchParams.set('reason', reason);
    }

    location.replace(u.href);
}

function dest(a) {
    return new URL(
        (a.residenceId === 'trsat' ? 'trsat/' : '') +
        ({
            student: 'mainpage.html',
            reception: 'recepcija.html',
            admin: 'admin.html'
        }[a.role]),
        root
    ).href;
}

function validKey(k) {
    if (typeof k !== 'string') return false;

    if (/^sb_publishable_[A-Za-z0-9_-]+$/.test(k)) {
        return !k.includes('REPLACE_ME');
    }

    try {
        let p = k.split('.')[1]
            .replace(/-/g, '+')
            .replace(/_/g, '/');

        return JSON.parse(
            atob(p.padEnd(Math.ceil(p.length / 4) * 4, '='))
        ).role === 'anon';

    } catch {
        return false;
    }
}

function init() {
    const c = window.DOM_AUTH_CONFIG;

    try {
        const u = new URL(c.url);

        if (
            u.protocol !== 'https:' ||
            !u.hostname.endsWith('.supabase.co') ||
            u.pathname !== '/' ||
            u.search ||
            u.hash ||
            u.username ||
            u.password ||
            !validKey(c.key)
        ) {
            throw Error();
        }

        sessionStorage.setItem(sk + '-check', '1');
        sessionStorage.removeItem(sk + '-check');

        client = window.supabase.createClient(
            u.origin,
            c.key,
            {
                auth: {
                    storage: sessionStorage,
                    storageKey: sk,
                    persistSession: true,
                    autoRefreshToken: true,
                    detectSessionInUrl: false
                }
            }
        );

        client.auth.onAuthStateChange(event => {
            if (event === 'SIGNED_OUT' && !signingOut) {
                serial++;
                login('expired');
            }
        });

        return true;

    } catch {
        gateMsg(
            'Prijava nije dostupna. Provjeri konfiguraciju i vezu.',
            'Authentication unavailable. Check your connection and configuration.',
            true
        );

        return false;
    }
}

async function logout() {
    signingOut = true;
    serial++;

    hide();

    gateMsg(
        'Odjava…',
        'Signing out…'
    );

    let ok = false;

    try {
        ok = !(await timed(
            () => client.auth.signOut({ scope: 'local' }),
            AUTH_TIMEOUT
        )).error;

    } catch {

    } finally {
        try {
            sessionStorage.removeItem(sk);
        } catch {}

        login(ok ? '' : 'logoutError');
    }
}

async function verify() {
    const seq = ++serial;
    const deadline = Date.now() + AUTH_TIMEOUT;

    const check = task => timed(
        task,
        Math.max(1, deadline - Date.now())
    );

    hide();

    gateMsg(
        'Provjera računa…',
        'Checking account…'
    );

    try {
        const session = await check(
            () => client.auth.getSession()
        );

        if (seq !== serial) return;
        if (session.error) throw session.error;

        if (!session.data.session) {
            return login('expired');
        }

        const { data: ud, error: ue } = await check(
            () => client.auth.getUser()
        );

        if (seq !== serial) return;

        if (ue || !ud?.user) {
            if (
                ue &&
                (!ue.status ||
                 ue.status === 429 ||
                 ue.status >= 500)
            ) {
                throw ue;
            }

            return logout();
        }

        const { data: a, error: ae } = await check(
            () => client.rpc('get_my_account')
        );

        if (seq !== serial) return;
        if (ae) throw ae;

        if (
            !a ||
            a.status !== 'ok' ||
            a.id !== ud.user.id ||
            !roles.includes(a.role) ||
            !['igk', 'trsat'].includes(a.residenceId)
        ) {
            await logout();
            return;
        }

        if (a.role !== role || a.residenceId !== site) {
            location.replace(dest(a));
            return;
        }

        account = a;
        user = ud.user;
        ready = true;

        // Ucitavanje podataka u pozadini.
        // Pocetna stranica vise ne ceka sve zahtjeve.
        void render(true);

        if (seq === serial && ready) {
            show();
        }

    } catch (error) {
        if (seq === serial) {
            hide();

            gateMsg(
                error?.code === 'REQUEST_TIMEOUT'
                    ? 'Provjera računa traje predugo. Pokušaj ponovno.'
                    : 'Nije moguće potvrditi račun. Pokušaj ponovno.',

                error?.code === 'REQUEST_TIMEOUT'
                    ? 'Account verification timed out. Try again.'
                    : 'Unable to verify your account. Try again.',

                true
            );
        }
    }
}

/* =====================================
   LIGHT / DARK MODE
===================================== */

function setTheme() {
    let t;

    try {
        t = localStorage.getItem('dom-app-login-theme');
    } catch {}

    document.documentElement.dataset.theme =
        t === 'dark' ? 'dark' : 'light';

    document.querySelectorAll('[data-real-theme]').forEach(b => {
        b.textContent = t === 'dark' ? '☀' : '☾';

        b.title = L(
            'Promijeni temu',
            'Change theme'
        );
    });
}

setTheme();

document.querySelectorAll('[data-real-theme]').forEach(b => {
    b.addEventListener('click', () => {
        try {
            localStorage.setItem(
                'dom-app-login-theme',
                document.documentElement.dataset.theme === 'dark'
                    ? 'light'
                    : 'dark'
            );
        } catch {}

        setTheme();
    });
});

document.querySelectorAll('[data-real-logout]').forEach(a => {
    a.addEventListener('click', e => {
        e.preventDefault();
        if (client) logout();
    });
});

if (!document.querySelector('[data-real-logout]')) {
    const toolbar = document.querySelector(
        '.dorm-header-actions,.top-actions,.ov-header-actions,.compact-header'
    );

    if (toolbar) {
        const a = btn(
            'restored-button',
            L('Odjava', 'Sign out'),
            () => logout()
        );

        a.dataset.realLogout = 'true';

        toolbar.append(a);
    }
}

document.querySelectorAll('[data-pending-form]').forEach(f => {
    f.addEventListener('submit', e => e.preventDefault());
});

/* =====================================
   DATE AND TIME
===================================== */

const tz = 'Europe/Zagreb';

const wall = () => {
    const p = Object.fromEntries(
        new Intl.DateTimeFormat('en-CA', {
            timeZone: tz,
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            hourCycle: 'h23'
        }).formatToParts(new Date()).map(x => [x.type, x.value])
    );

    return {
        date: `${p.year}-${p.month}-${p.day}`,
        minute: Number(p.hour) * 60 + Number(p.minute)
    };
};

const add = (date, n) => {
    const d = new Date(date + 'T12:00:00Z');

    d.setUTCDate(d.getUTCDate() + n);

    return d.toISOString().slice(0, 10);
};

const dateFmt = (date, opts = { dateStyle: 'medium' }) =>
    new Intl.DateTimeFormat(
        lang() === 'en' ? 'en-GB' : 'hr-HR',
        {
            timeZone: 'UTC',
            ...opts
        }
    ).format(new Date(date + 'T12:00:00Z'));

const stamp = x => {
    try {
        return new Intl.DateTimeFormat(
            lang() === 'en' ? 'en-GB' : 'hr-HR',
            {
                timeZone: tz,
                dateStyle: 'short',
                timeStyle: 'short'
            }
        ).format(new Date(x));

    } catch {
        return '—';
    }
};

const clock = m =>
    String(Math.floor(m / 60)).padStart(2, '0') +
    ':' +
    String(m % 60).padStart(2, '0');

/* =====================================
   ACTIVITIES
===================================== */

const meta = {
    laundry: [
        'Praonica',
        'Laundry',
        'praonica.html',
        'recepcija-praonica.html',
        '#c3e6fb',
        '#258bc7',
        '#d0ebfc'
    ],

    dryers: [
        'Sušilice',
        'Dryers',
        'susilice.html',
        'recepcija-susilice.html',
        '#b4edf0',
        '#149b83',
        '#c5f1f3'
    ],

    gym: [
        'Teretana',
        'Gym',
        'teretana.html',
        'recepcija-teretana.html',
        '#d1d5db',
        '#626d79',
        '#dbe0e5'
    ],

    playstation: [
        site === 'trsat' ? 'PlayStation soba' : 'Veselica',
        site === 'trsat' ? 'PlayStation room' : 'Veselica',
        'veselica.html',
        'recepcija-veselica.html',
        '#b9a2e8',
        '#7956b3',
        '#e1d4f6'
    ],

    sports: [
        'Sportska oprema',
        'Sports equipment',
        'sportska-oprema.html',
        'recepcija-sportska-oprema.html',
        '#efd18a',
        '#a37b2c',
        '#f8e6bc'
    ],

    games: [
        'Društvene igre',
        'Board games',
        'drustvene-igre.html',
        'recepcija-drustvene-igre.html',
        '#ffce9d',
        '#b95d20',
        '#ffe5cd'
    ],

    issues: [
        'Prijave problema',
        'Issue reports',
        'prijava-problema.html',
        'recepcija-prijave.html',
        '#f9d5d9',
        '#bd4545',
        '#fbe4e7'
    ],

    students: [
        'Studenti',
        'Students',
        'profil.html',
        'recepcija-studenti.html',
        '#dceefa',
        '#17699e',
        '#e4f2fc'
    ],

    stats: [
        'Dnevni pregled',
        'Daily overview',
        'moje-rezervacije.html',
        'recepcija-statistika.html',
        '#dceee4',
        '#26795d',
        '#e3f3eb'
    ],

    barbecue: [
        'Roštilj',
        'Barbecue',
        'rostilj.html',
        'recepcija-rostilj.html',
        '#f4dfc5',
        '#a9622e',
        '#faead7'
    ]
};

const name = k => meta[k]
    ? L(meta[k][0], meta[k][1])
    : k;

const modules = [
    'laundry',
    'dryers',
    'gym',
    'playstation',
    'sports',
    'games'
];

function art(k, cls = 'rx-art') {
    const a = el('span', cls);

    a.style.setProperty(
        '--rx-art',
        meta[k]?.[4] || '#dceefa'
    );

    a.innerHTML =
        window.DORM_RECEPTION_ICONS?.[k] ||
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M8 12h8"/></svg>';

    a.setAttribute('aria-hidden', 'true');

    return a;
}

const pending = () => ({
    text: L('U pripremi', 'Pending'),
    state: 'unknown'
});

const unknown = () => ({
    text: L('Nema podataka', 'Status unavailable'),
    state: 'unknown'
});

const closed = () => ({
    text: L('Zatvoreno', 'Closed'),
    state: 'closure'
});

function errState(e) {
    return /ACTIVITY_NOT_AVAILABLE|RULES_NOT_CONFIGURED|GYM_DISABLED|GYM_NOT|ROOM_DISABLED|NOT_CONFIGURED|ROOM_NOT_AVAILABLE|GYM_NOT_AVAILABLE|ACTIVITY_DISABLED/i.test(
        e?.message || ''
    ) ? pending() : unknown();
}

/* =====================================
   SUPABASE REQUESTS
===================================== */

async function rpc(n, args = {}) {
    try {
        const { data, error } = await readRequest(
            () => client.rpc(n, args)
        );

        if (error) return { error };

        return { data };

    } catch (error) {
        return { error };
    }
}

async function query(table, columns, fn = q => q) {
    try {
        const { data, error } = await readRequest(
            () => fn(
                client
                    .from(table)
                    .select(columns)
                    .eq('residence_id', site)
            )
        );

        return error ? { error } : { data };

    } catch (error) {
        return { error };
    }
}

/* =====================================
   MACHINE AVAILABILITY
===================================== */

async function machineSummary(k) {
    let r = await rpc(
        'machine_availability_now',
        { p_activity: k }
    );

    let label = L(
        'slobodno sada',
        'free now'
    );

    if (
        r.error &&
        ['PGRST202', '42883'].includes(r.error.code)
    ) {
        let { date, minute } = wall();

        let slot = (Math.floor(minute / 30) + 1) * 30;

        if (slot === 1440) {
            date = add(date, 1);
            slot = 0;
        }

        r = await rpc('machine_availability', {
            p_activity: k,
            p_date: date
        });

        if (!r.error) {
            r.data = (r.data || []).filter(
                x => x.slot_minute === slot
            );

            label = L(
                `slobodno u ${clock(slot)}`,
                `free at ${clock(slot)}`
            );

            if (date !== wall().date) {
                label += L(' sutra', ' tomorrow');
            }
        }
    }

    if (r.error) return errState(r.error);

    const a = r.data;

    if (!Array.isArray(a) || !a.length) {
        return pending();
    }

    const count = a.filter(
        x => x.status === 'free'
    ).length;

    return {
        text: L(
            `${count} od ${a.length} ${label}`,
            `${count} of ${a.length} ${label}`
        ),

        state: count
            ? 'free'
            : a.every(x => x.status === 'blocked')
                ? 'closure'
                : 'busy'
    };
}

async function availability(k) {
    if (k === 'laundry' || k === 'dryers') {
        return machineSummary(k);
    }

    if (k === 'gym') {
        const r = await rpc('gym_occupancy');

        if (r.error) return errState(r.error);

        const x = r.data?.[0];

        return !x
            ? pending()
            : !x.is_open
                ? closed()
                : {
                    text: L(
                        `${x.free_count} od ${x.capacity} slobodno`,
                        `${x.free_count} of ${x.capacity} free`
                    ),

                    state: x.free_count ? 'free' : 'busy'
                };
    }

    if (k === 'playstation') {
        const r = await rpc('room_availability');

        if (r.error) return errState(r.error);

        const x = r.data?.[0];

        return !x || x.status === 'disabled'
            ? pending()
            : x.status === 'closed'
                ? closed()
                : {
                    text: x.available
                        ? L('Slobodno', 'Available')
                        : L('Zauzeto', 'Occupied'),

                    state: x.available ? 'free' : 'busy'
                };
    }

    const r = await rpc('loan_availability', {
        p_activity: k
    });

    if (r.error) return errState(r.error);

    const a = r.data || [];

    if (
        !a.length ||
        a[0].mode !== 'demo' ||
        a.some(x =>
            x.total == null ||
            x.available == null ||
            !x.stock_confirmed
        )
    ) {
        return pending();
    }

    if (!a[0].is_open) return closed();

    const n = a.reduce((s, x) => s + x.available, 0);
    const t = a.reduce((s, x) => s + x.total, 0);

    return {
        text: L(
            `${n} od ${t} dostupno`,
            `${n} of ${t} available`
        ),

        state: n ? 'free' : 'busy'
    };
}

/* =====================================
   UI HELPERS
===================================== */

function statusNode(node, s, rx = false) {
    if (!node) return;

    node.dataset.state = s.state;

    if (rx) {
        node.textContent = s.text;
    } else {
        node.replaceChildren(
            el('span', 'ov-dot'),
            el('span', '', s.text)
        );
    }
}

function panel(host, title, detail) {
    const p = el('section', 'dc-panel');

    if (title) {
        p.append(el('h2', '', title));
    }

    if (detail) {
        p.append(el('p', 'restored-muted', detail));
    }

    host.append(p);

    return p;
}

function item(host, title, detail) {
    const a = el('article', 'restored-item');

    a.append(el('strong', '', title));

    if (detail !== undefined) {
        a.append(el('small', '', detail));
    }

    host.append(a);

    return a;
}

function textResult(host, r, empty) {
    if (r.error) {
        host.append(
            el('p', 'restored-muted', errState(r.error).text)
        );

        return false;
    }

    if (!Array.isArray(r.data) || !r.data.length) {
        host.append(
            el('p', 'restored-muted', empty)
        );

        return false;
    }

    return true;
}

/* =====================================
   ANNOUNCEMENTS AND RESERVATIONS
===================================== */

function boardRows(host, r, limit = 20) {
    host.replaceChildren();

    if (!textResult(
        host,
        r,
        L(
            'Trenutno nema novih objava doma.',
            'No residence announcements.'
        )
    )) return;

    for (const x of r.data.slice(0, limit)) {
        const a = el('article', 'restored-board-item');

        a.append(
            el(
                'strong',
                '',
                (x.important ? '★ ' : '') +
                (lang() === 'en'
                    ? (x.title_en || x.title_hr)
                    : x.title_hr)
            ),

            el(
                'p',
                '',
                lang() === 'en'
                    ? (x.body_en || x.body_hr)
                    : x.body_hr
            ),

            el(
                'small',
                'restored-muted',
                stamp(x.published_at)
            )
        );

        host.append(a);
    }
}

const boardQuery = () => query(
    'residence_announcements',
    'title_hr,title_en,body_hr,body_en,important,published_at',
    q => q
        .is('withdrawn_at', null)
        .order('published_at', { ascending: false })
        .limit(20)
);

const bookingsQuery = () => query(
    'machine_reservations',
    'id,activity_code,machine_number,booking_date,slot_minute,starts_at,cancelled_at',
    q => q
        .eq('student_id', account.id)
        .is('cancelled_at', null)
        .gte('booking_date', wall().date)
        .order('starts_at')
        .limit(200)
);

function drawBookings(host, r, kind) {
    host.replaceChildren();

    if (r.error) {
        host.append(
            el('p', 'restored-muted', unknown().text)
        );

        return;
    }

    const a = (r.data || []).filter(
        x =>
            (!kind || x.activity_code === kind) &&
            new Date(x.starts_at).getTime() + 1800000 > Date.now()
    );

    if (!a.length) {
        host.append(
            el(
                'p',
                'restored-muted',
                L(
                    'Nema nadolazećih rezervacija.',
                    'No upcoming bookings.'
                )
            )
        );

        return;
    }

    for (const x of a) {
        item(
            host,
            `${name(x.activity_code)} · ${x.machine_number}`,
            `${dateFmt(x.booking_date)} · ${clock(x.slot_minute)}–${clock(x.slot_minute + 30)}`
        );
    }
}

/* =====================================
   STUDENT HOME
===================================== */

async function home() {
    put(
        'restored-greeting',
        L(
            `Bok, ${account.firstName}!`,
            `Hi, ${account.firstName}!`
        )
    );

    for (const b of document.querySelectorAll('[data-target]')) {
        b.onclick = () => location.href = b.dataset.target;
    }

    const seq = serial;

    for (const k of modules) {
        statusNode(
            document.querySelector(
                `[data-activity="${k}"] .ov-availability`
            ),
            {
                text: L('Učitavanje…', 'Loading…'),
                state: 'unknown'
            }
        );
    }

    const board = $('db-board-entries');

    if (board) {
        board.replaceChildren(
            el(
                'p',
                'db-empty',
                L('Učitavanje objava…', 'Loading announcements…')
            )
        );
    }

    const upcoming = $('dorm-upcoming');

    if (upcoming) {
        upcoming.hidden = true;
        upcoming.replaceChildren();
    }

    const all = modules.map(async k => {
        const s = await availability(k);

        if (seq === serial && ready) {
            statusNode(
                document.querySelector(
                    `[data-activity="${k}"] .ov-availability`
                ),
                s
            );
        }
    });

    const b = boardQuery().then(r => {
        if (seq === serial && ready) {
            boardRows($('db-board-entries'), r, 3);
        }
    });

    const up = bookingsQuery().then(r => {
        if (seq !== serial || !ready) return;

        const host = $('dorm-upcoming');

        host.replaceChildren();

        const a = (r.data || []).filter(
            x => new Date(x.starts_at).getTime() + 1800000 > Date.now()
        ).slice(0, 3);

        host.hidden = !!r.error || !a.length;

        if (!host.hidden) {
            host.append(
                el(
                    'h2',
                    '',
                    L('Moje rezervacije', 'My bookings')
                )
            );

            const g = el('div', 'restored-grid');

            drawBookings(g, { data: a });

            host.append(g);
        }
    });

    $('notifications').onclick = async () => {
        const d = $('detail');

        put(
            'detailTitle',
            L('Moje obavijesti', 'My notifications')
        );

        $('detailArt').replaceChildren();

        put(
            'detailDescription',
            L('Učitavanje…', 'Loading…')
        );

        d.showModal();

        const r = await query(
            'notifications',
            'title_hr,title_en,created_at,read_at',
            q => q
                .eq('student_id', account.id)
                .order('created_at', { ascending: false })
                .limit(20)
        );

        if (seq !== serial || !ready) return;

        const host = $('detailDescription');

        host.replaceChildren();

        if (textResult(
            host,
            r,
            L('Nema obavijesti.', 'No notifications.')
        )) {
            for (const x of r.data) {
                host.append(
                    el(
                        'p',
                        '',
                        `${lang() === 'en' ? x.title_en : x.title_hr} · ${stamp(x.created_at)}`
                    )
                );
            }
        }
    };

    put(
        'ov-availability-note',
        L(
            'Dostupnost prema testnoj bazi Supabase, ne fizičkom stanju uređaja.',
            'Availability from the Supabase test database, not the physical device status.'
        )
    );

    await Promise.all([...all, b, up]);
}

/* =====================================
   RECEPTION
===================================== */

function rxTile(k, s) {
    const m = meta[k];

    const a = link('rx-tile', '', m[3]);

    a.dataset.module = k;

    a.style.setProperty('--rx-color', m[5]);
    a.style.setProperty('--rx-hover', m[6]);

    const st = el('span', 'rx-state');

    statusNode(st, s, true);

    a.append(
        art(k),
        el('strong', '', name(k)),
        st
    );

    return a;
}

function rxRow(k, t, sub, h) {
    const a = link('rx-row', '', h);
    const c = el('span', 'rx-row-copy');

    c.append(
        el('strong', '', t),
        el('small', '', sub)
    );

    a.append(
        art(k),
        c,
        el('span', 'dorm-arrow dorm-arrow-right')
    );

    return a;
}

function rxKpi(k, t, v, sub, h) {
    const a = link('rx-kpi', '', h);
    const top = el('div', 'rx-kpi-top');

    top.append(
        el('span', '', t),
        art(k, 'rx-kpi-icon')
    );

    a.append(
        top,
        el('strong', '', v),
        el('small', '', sub)
    );

    return a;
}

async function reception() {
    const seq = serial;

    put(
        'rx-subtitle',
        L(
            `Recepcija · ${site === 'igk' ? 'IGK' : 'Trsat'} · ${account.firstName} ${account.lastName}`,
            `Reception · ${site === 'igk' ? 'IGK' : 'Trsat'} · ${account.firstName} ${account.lastName}`
        )
    );

    put(
        'rx-date',
        dateFmt(wall().date, { dateStyle: 'full' })
    );

    put(
        'rx-demo',
        L('Supabase · testno okruženje', 'Supabase · test environment')
    );

    const host = $('rx-modules');

    const ks = [
        ...modules,
        ...(site === 'trsat' ? ['barbecue'] : []),
        'issues',
        'students',
        'stats'
    ];

    host.replaceChildren(
        ...ks.map(k => rxTile(k, pending()))
    );

    $('rx-quick').replaceChildren(
        rxRow(
            'students',
            L('Pronađi studenta', 'Find a student'),
            '',
            'recepcija-studenti.html'
        ),

        rxRow(
            'sports',
            L('Domske iskaznice i razduživanje', 'Residence cards and returns'),
            '',
            'recepcija-razduzivanje.html'
        ),

        rxRow(
            'issues',
            L('Čišćenje / zatvaranje', 'Cleaning / closures'),
            '',
            'recepcija-zatvaranja.html'
        ),

        rxRow(
            'stats',
            L('Konfiguracija', 'Configuration'),
            '',
            'recepcija-konfiguracija.html'
        )
    );

    for (const id of ['rx-alerts', 'rx-recent', 'rx-notes']) {
        $(id).replaceChildren(
            el(
                'p',
                'rx-empty',
                L('Prikaz još nije povezan.', 'Not connected yet.')
            )
        );
    }

    put(
        'rx-custody',
        L(
            'Pregled zadržanih iskaznica iz baze.',
            'View held cards from the database.'
        )
    );

    $('rx-kpis').replaceChildren(
        rxKpi(
            'laundry',
            L('Današnji termini', 'Today’s slots'),
            '—',
            L('Polusatni termini', 'Half-hour slots'),
            'recepcija-praonica.html'
        ),

        rxKpi(
            'sports',
            L('Aktivna zaduženja', 'Outstanding items'),
            '—',
            L('U povezivanju', 'Pending'),
            'recepcija-razduzivanje.html'
        ),

        rxKpi(
            'issues',
            L('Neriješene prijave', 'Open issues'),
            '—',
            L('Kvarovi i problemi doma', 'Residence issues'),
            'recepcija-prijave.html'
        )
    );

    await Promise.all([
        ...modules.map(async k => {
            const s = await availability(k);

            if (seq === serial && ready) {
                statusNode(
                    host.querySelector(
                        `[data-module="${k}"] .rx-state`
                    ),
                    s,
                    true
                );
            }
        }),

        query(
            'machine_reservations',
            'id',
            q => q
                .eq('booking_date', wall().date)
                .is('cancelled_at', null)
        ).then(r => {
            if (seq === serial && ready && !r.error) {
                $('rx-kpis').children[0]
                    .querySelector('strong')
                    .textContent = r.data.length;
            }
        }),

        query(
            'issue_reports',
            'id,status',
            q => q.neq('status', 'resolved')
        ).then(r => {
            if (seq === serial && ready && !r.error) {
                $('rx-kpis').children[2]
                    .querySelector('strong')
                    .textContent = r.data.length;
            }
        })
    ]);
}

/* =====================================
   ADMINISTRATION
===================================== */

const tabs = [
    ['home', 'Pregled', 'Overview', 'Sažetak naselja', 'Residence summary', '#dceefa'],

    ['students', 'Studenti', 'Students', 'Računi i iskaznice', 'Records and cards', '#c3e6fb', 'admin-studenti.html'],

    ['staff', 'Zaposlenici', 'Staff', 'Evidencija djelatnika', 'Staff directory', '#d1d5db', 'admin-djelatnici.html'],

    ['activities', 'Aktivnosti', 'Activities', 'Pravila i ograničenja', 'Rules and limits', '#b4edf0'],

    ['prices', 'Cjenik', 'Prices', 'Cijene usluga', 'Service prices', '#efd18a'],

    ['inventory', 'Inventar', 'Inventory', 'Uređaji, oprema i igre', 'Machines, equipment and games', '#ffce9d'],

    ['stats', 'Statistika', 'Statistics', 'Zbirni izvještaji naselja', 'Aggregate residence reports', '#b9a2e8', 'admin-statistika.html'],

    ['audit', 'Evidencija promjena', 'Change log', 'Radnje djelatnika', 'Staff actions', '#f9d5d9'],

    ['settings', 'Postavke naselja', 'Residence settings', 'Informacije i kontakti', 'Information and contacts', '#dceee4', 'admin-postavke.html']
];

const paths = {
    home: 'M3 10 12 3l9 7M5 9v12h14V9M9 21v-7h6v7',
    students: 'M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
    staff: 'M9 5V3h6v2M3 7h18v14H3zM3 12h18',
    activities: 'M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2m10 10 2 2',
    prices: 'M8 5h8M8 12h8M8 19h8',
    inventory: 'M3 7 12 3l9 4v10l-9 4-9-4zM3 7l9 5 9-5M12 12v9',
    stats: 'M3 3v18h18M7 16v-4m5 4V7m5 9v-6',
    audit: 'M5 3h14v18H5zM8 8h8M8 12h8M8 16h5',
    settings: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v4m0 12v4M2 12h4m12 0h4'
};

function adminIcon(id) {
    const a = el('span');

    a.innerHTML =
        `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[id] || paths.home}"/></svg>`;

    return a.firstChild;
}

async function admin() {
    const seq = serial;
    const tab = location.hash.slice(1) || 'home';

    put(
        'admin-header-site',
        L('Administrator', 'Administrator') +
        ' · ' +
        (site === 'igk' ? 'IGK' : 'Trsat') +
        ' · ' +
        account.firstName
    );

    put(
        'admin-welcome',
        L('Administracija naselja', 'Residence administration')
    );

    put(
        'admin-desc',
        L(
            'Pravila, resursi i evidencija na jednom mjestu.',
            'Rules, resources and records in one place.'
        )
    );

    put('admin-site', site === 'igk' ? 'IGK' : 'Trsat');

    put(
        'admin-warning',
        L(
            'Stvarni računi · testna baza. Operativne izmjene još nisu omogućene.',
            'Real accounts · test database. Operational changes are not enabled yet.'
        )
    );

    const nav = $('admin-nav');
    const host = $('admin-content');

    nav.replaceChildren();

    for (const t of tabs) {
        const a = link('', '', t[6] || '#' + t[0]);

        a.append(
            adminIcon(t[0]),
            el('span', '', L(t[1], t[2]))
        );

        if (t[0] === tab) {
            a.setAttribute('aria-current', 'page');
        }

        nav.append(a);
    }

    host.replaceChildren();

    if (tab === 'audit') {
        const p = panel(
            host,
            L('Evidencija aktivnosti djelatnika', 'Staff activity log'),
            L('Današnji zapisi iz Supabasea.', 'Today’s entries from Supabase.')
        );

        const r = await rpc(
            'get_staff_activity_log',
            { p_limit: 100 }
        );

        if (seq !== serial || !ready) return;

        if (textResult(
            p,
            r,
            L('Danas nema zapisa.', 'No entries today.')
        )) {
            for (const x of r.data) {
                item(
                    p,
                    x.actor_label + ' · ' + x.action_code,
                    stamp(x.occurred_at) + ' · ' + name(x.module)
                );
            }
        }

        return;
    }

    if (['activities', 'inventory'].includes(tab)) {
        const p = panel(
            host,
            L('Dostupnost aktivnosti', 'Activity availability')
        );

        const g = el('div', 'restored-grid');

        p.append(g);

        await Promise.all(
            modules.map(async k => {
                const s = await availability(k);

                if (seq === serial && ready) {
                    item(g, name(k), s.text);
                }
            })
        );

        return;
    }

    if (tab !== 'home') {
        panel(
            host,
            L('U povezivanju', 'Pending'),
            L(
                'Ovaj dio još nije spojen na stvarne podatke.',
                'This area is not connected yet.'
            )
        );

        return;
    }

    const metrics = el('div', 'admin-metrics');

    for (const t of [
        L('Aktivni moduli', 'Enabled modules'),
        L('Studentski računi', 'Student accounts'),
        L('Djelatnici', 'Staff')
    ]) {
        const a = el('div', 'admin-metric');

        a.append(
            el('strong', '', '—'),
            el('small', '', t)
        );

        metrics.append(a);
    }

    host.append(
        metrics,
        el('h2', '', L('Upravljanje naseljem', 'Manage residence'))
    );

    const g = el('div', 'admin-grid');

    for (const t of tabs.slice(1)) {
        const a = link(
            'admin-card',
            '',
            t[6] || '#' + t[0]
        );

        const ar = el('span', 'admin-art');
        const c = el('div', 'admin-copy');

        ar.style.background = t[5];

        ar.append(adminIcon(t[0]));

        c.append(
            el('strong', '', L(t[1], t[2])),
            el('small', '', L(t[3], t[4]))
        );

        a.append(
            ar,
            c,
            el('span', 'admin-next', '›')
        );

        g.append(a);
    }

    host.append(g);
}

/* =====================================
   LAUNDRY AND DRYERS
===================================== */

let selectedDate = null;
let selectedMachine = null;
let period = -1;
let allExpanded = false;
let machineRows = [];
let dateRequest = 0;

function dateLimit() {
    return site === 'igk' ? 30 : 0;
}

function drawDates() {
    const today = wall().date;
    const max = add(today, dateLimit());

    if (
        !selectedDate ||
        selectedDate < today ||
        selectedDate > max
    ) {
        selectedDate = today;
    }

    const delta = Math.round(
        (
            new Date(selectedDate + 'T12:00Z') -
            new Date(today + 'T12:00Z')
        ) / 86400000
    );

    const first = Math.floor(delta / 7) * 7;

    const picker = $('date-picker');

    picker.min = today;
    picker.max = max;
    picker.value = selectedDate;

    put(
        'date-label',
        dateFmt(selectedDate, { dateStyle: 'full' })
    );

    put(
        'date-window',
        L(
            'Pregled do ' + dateFmt(max),
            'View through ' + dateFmt(max)
        )
    );

    $('prev-week').disabled = first === 0;
    $('next-week').disabled = first + 7 > dateLimit();

    const g = $('dates');

    g.replaceChildren();

    for (
        let i = first;
        i <= Math.min(first + 6, dateLimit());
        i++
    ) {
        const d = add(today, i);

        const b = btn(
            'choice date',
            '',
            () => changeDate(d)
        );

        b.dataset.date = d;

        b.setAttribute(
            'aria-pressed',
            String(d === selectedDate)
        );

        b.append(
            el(
                'span',
                '',
                i === 0
                    ? L('Danas', 'Today')
                    : dateFmt(d, { weekday: 'short' })
            ),

            el('strong', '', Number(d.slice(-2))),

            el('small', '', dateFmt(d, { month: 'short' }))
        );

        g.append(b);
    }
}

function changeDate(d) {
    selectedDate = d;
    drawDates();
    loadMachines();
}

const mKind = () =>
    view.includes('dryers') ? 'dryers' : 'laundry';

const mName = () =>
    mKind() === 'dryers'
        ? L('Sušilica', 'Dryer')
        : L('Perilica', 'Machine');

const states = {
    free: ['Slobodno', 'Available'],
    booked: ['Zauzeto', 'Booked'],
    mine: ['Moja rezervacija', 'My booking'],
    blocked: ['Nedostupno', 'Unavailable'],
    past: ['Prošlo', 'Past']
};

function drawSlots() {
    const rows = machineRows.filter(
        x => x.machine_number === selectedMachine
    );

    put(
        'machine-pill',
        selectedMachine == null
            ? '—'
            : `${mName()} ${selectedMachine}`
    );

    const g = $('slots');
    const track = $('availability-track');
    const periods = $('periods');

    g.replaceChildren();
    track.replaceChildren();
    periods.replaceChildren();

    if (!rows.length) return;

    put(
        'slot-hint',
        L(
            'Dostupnost prema rasporedu · 30 min',
            'Availability from the schedule · 30 min'
        )
    );

    const labels = [
        [L('Cijeli dan', 'All day'), -1],
        [L('Noć', 'Night'), 0],
        [L('Jutro', 'Morning'), 1],
        [L('Popodne', 'Afternoon'), 2],
        [L('Večer', 'Evening'), 3]
    ];

    for (const [t, i] of labels) {
        const b = btn(
            'choice',
            t,
            () => {
                period = i;
                drawSlots();
            }
        );

        b.setAttribute(
            'aria-pressed',
            String(period === i)
        );

        periods.append(b);
    }

    for (const x of rows) {
        const a = el('span', 'availability-block');

        a.dataset.state = x.status;

        a.title =
            clock(x.slot_minute) +
            ' · ' +
            L(...(states[x.status] || ['Nema podataka', 'Unknown']));

        track.append(a);
    }

    const visible = period === -1
        ? [0, 1, 2, 3]
        : [period];

    for (const i of visible) {
        const a = rows.filter(
            x => Math.floor(x.slot_minute / 360) === i
        );

        const card = el('section', 'period-card expanded');

        const toggle = btn(
            'period-toggle',
            '',
            () => {
                content.hidden = !content.hidden;

                toggle.setAttribute(
                    'aria-expanded',
                    String(!content.hidden)
                );
            }
        );

        toggle.append(
            el(
                'strong',
                '',
                `${clock(i * 360)} – ${clock((i + 1) * 360)}`
            ),

            el(
                'span',
                'free-count',
                `${a.filter(x => x.status === 'free').length} ${L('slob.', 'free')}`
            ),

            el('span', 'machine-chevron')
        );

        const content = el('div', 'period-content');

        content.hidden =
            period === -1 &&
            !allExpanded &&
            i !== visible.find(
                j => rows.some(
                    x =>
                        Math.floor(x.slot_minute / 360) === j &&
                        x.status === 'free'
                )
            );

        toggle.setAttribute(
            'aria-expanded',
            String(!content.hidden)
        );

        for (const x of a) {
            const b = el('button', 'choice slot');

            b.type = 'button';
            b.dataset.state = x.status;
            b.disabled = true;

            b.append(
                el(
                    'strong',
                    '',
                    `${clock(x.slot_minute)}–${clock(x.slot_minute + 30)}`
                ),

                el(
                    'small',
                    'restored-slot-label',
                    L(...(states[x.status] || ['Nema podataka', 'Unknown']))
                )
            );

            content.append(b);
        }

        card.append(toggle, content);
        g.append(card);
    }

    put(
        'show-all',
        allExpanded
            ? L('Sažmi sve', 'Collapse all')
            : L('Prikaži sve', 'Show all')
    );

    $('show-all').setAttribute(
        'aria-pressed',
        String(allExpanded)
    );

    const mine = rows.filter(
        x => x.status === 'mine'
    ).length;

    put('limit-count', String(mine));
    put('picked-count', '0');

    put(
        'selection',
        L(
            'Pregled rasporeda · rezerviranje i otkazivanje još nisu aktivni.',
            'Schedule preview · booking and cancellation are not enabled yet.'
        )
    );
}

async function loadMachines() {
    const req = ++dateRequest;
    const seq = serial;
    const kind = mKind();

    put(
        'status',
        L('Učitavanje rasporeda…', 'Loading schedule…')
    );

    $('machines').replaceChildren();
    $('slots').replaceChildren();
    $('availability-track').replaceChildren();

    put('machine-pill', '—');
    put('limit-count', '—');
    put('picked-count', '0');

    const r = await rpc(
        'machine_availability',
        {
            p_activity: kind,
            p_date: selectedDate
        }
    );

    if (
        req !== dateRequest ||
        seq !== serial ||
        !ready
    ) return;

    machineRows = Array.isArray(r.data)
        ? r.data
        : [];

    if (r.error || !machineRows.length) {
        put(
            'status',
            r.error
                ? errState(r.error).text
                : pending().text
        );

        selectedMachine = null;
        drawSlots();

        return;
    }

    put('status', '');

    const ids = [
        ...new Set(
            machineRows.map(x => x.machine_number)
        )
    ];

    if (!ids.includes(selectedMachine)) {
        selectedMachine = ids[0];
    }

    function drawMachines() {
        const g = $('machines');

        g.replaceChildren();

        for (const id of ids) {
            const n = machineRows.filter(
                x =>
                    x.machine_number === id &&
                    x.status === 'free'
            ).length;

            const b = btn(
                'choice machine',
                '',
                () => {
                    selectedMachine = id;
                    drawMachines();
                    drawSlots();
                }
            );

            b.dataset.machine = id;

            b.setAttribute(
                'aria-pressed',
                String(id === selectedMachine)
            );

            b.append(
                $('washer-icon').content.cloneNode(true),
                el('strong', '', `${mName()} ${id}`),
                el('small', '', `${L('Slobodno', 'Free')}: ${n}`)
            );

            g.append(b);
        }
    }

    drawMachines();
    drawSlots();
}

async function machinePage() {
    document.body.classList.add('restored-readonly');

    drawDates();

    $('date-picker').onchange = e =>
        changeDate(e.target.value || wall().date);

    $('prev-week').onclick = () =>
        changeDate(
            add(selectedDate, -7) < wall().date
                ? wall().date
                : add(selectedDate, -7)
        );

    $('next-week').onclick = () =>
        changeDate(
            add(selectedDate, 7) > add(wall().date, dateLimit())
                ? add(wall().date, dateLimit())
                : add(selectedDate, 7)
        );

    $('show-all').onclick = () => {
        allExpanded = !allExpanded;
        period = -1;
        drawSlots();
    };

    $('find-first').onclick = async () => {
        const seq = serial;

        let d = wall().date;

        for (
            let i = 0;
            i <= dateLimit();
            i++, d = add(d, 1)
        ) {
            if (seq !== serial || !ready) return;

            const r = await rpc(
                'machine_availability',
                {
                    p_activity: mKind(),
                    p_date: d
                }
            );

            if (r.error) break;

            const x = (r.data || [])
                .filter(y => y.status === 'free')
                .sort((a, b) => a.slot_minute - b.slot_minute)[0];

            if (x) {
                selectedMachine = x.machine_number;
                period = Math.floor(x.slot_minute / 360);

                changeDate(d);

                return;
            }
        }

        put(
            'status',
            L(
                'Nije pronađen slobodan termin ili modul nije dostupan.',
                'No available slot found or module unavailable.'
            )
        );
    };

    $('book-tab').onclick = () => {
        $('book-panel').hidden = false;
        $('list-panel').hidden = true;

        $('book-tab').setAttribute('aria-selected', 'true');
        $('list-tab').setAttribute('aria-selected', 'false');
    };

    $('list-tab').onclick = async () => {
        $('book-panel').hidden = true;
        $('list-panel').hidden = false;

        $('book-tab').setAttribute('aria-selected', 'false');
        $('list-tab').setAttribute('aria-selected', 'true');

        const seq = serial;
        const r = await bookingsQuery();

        if (seq === serial && ready) {
            drawBookings($('upcoming'), r, mKind());
        }
    };

    if ($('rules-toggle')) {
        $('rules-toggle').onclick = () => {
            const p = $('rules-panel');

            p.hidden = !p.hidden;

            $('rules-toggle').setAttribute(
                'aria-expanded',
                String(!p.hidden)
            );
        };
    }

    await loadMachines();
}

/* =====================================
   STAFF MACHINE VIEW
===================================== */

async function staffMachine(host) {
    const p = panel(
        host,
        L('Dostupnost uređaja', 'Machine availability'),
        L(
            'Pregled iz baze; izmjene kvarova još nisu omogućene.',
            'Database view; outage changes not enabled yet.'
        )
    );

    const tools = el('div', 'restored-module-tools');
    const date = el('input');

    date.type = 'date';
    date.min = wall().date;
    date.max = add(wall().date, dateLimit());
    date.value = selectedDate || wall().date;

    tools.append(date);
    p.append(tools);

    const g = el('div', 'restored-grid');

    p.append(g);

    async function load() {
        selectedDate = date.value;

        g.replaceChildren(
            el('p', 'restored-muted', L('Učitavanje…', 'Loading…'))
        );

        const seq = serial;

        const r = await rpc(
            'machine_availability',
            {
                p_activity: mKind(),
                p_date: date.value
            }
        );

        if (seq !== serial || !ready) return;

        g.replaceChildren();

        if (!textResult(
            g,
            r,
            L('Modul u pripremi.', 'Module pending.')
        )) return;

        for (const id of [
            ...new Set(r.data.map(x => x.machine_number))
        ]) {
            const rows = r.data.filter(
                x => x.machine_number === id
            );

            const a = item(
                g,
                `${mName()} ${id}`,
                `${rows.filter(x => x.status === 'free').length} ${L('slobodnih termina', 'available slots')}`
            );

            const detail = el('details');

            detail.append(
                el('summary', '', L('Termini', 'Slots'))
            );

            for (const x of rows) {
                detail.append(
                    el(
                        'p',
                        'restored-slot-label',
                        `${clock(x.slot_minute)} · ${L(...(states[x.status] || ['Nema podataka', 'Unknown']))}`
                    )
                );
            }

            a.append(detail);
        }
    }

    date.onchange = load;

    await load();
}

/* =====================================
   OTHER MODULES
===================================== */

async function modulePage() {
    const host = $('restored-module');

    if (!host) return;

    host.replaceChildren();

    const seq = serial;

    const safe = () => seq === serial && ready;

    if (view.startsWith('staff-')) {
        return staffMachine(host);
    }

    if (view === 'profile') {
        const p = panel(
            host,
            L('Moj račun', 'My account')
        );

        const dl = el('dl', 'restored-profile');

        for (const [t, v] of [
            [
                L('Ime i prezime', 'Name'),
                account.firstName + ' ' + account.lastName
            ],

            ['E-mail', user.email],

            [
                L('Studentski dom', 'Residence'),
                site === 'igk' ? 'IGK' : 'Trsat'
            ],

            [
                L('Uloga', 'Role'),
                L('Student', 'Student')
            ]
        ]) {
            dl.append(
                el('dt', '', t),
                el('dd', '', v || '—')
            );
        }

        p.append(dl);

        return;
    }

    /* MENZA - PENDING */

    if (view === 'menza') {
        const p = panel(
            host,
            L('Današnji jelovnik', 'Today’s menu'),
            L(
                'Menza je na čekanju dok SCRI portal ponovno ne bude dostupan.',
                'Dining is pending until the SCRI portal is available again.'
            )
        );

        const g = el('div', 'restored-grid');

        p.append(g);

        const names = [
            'Restoran Index',
            'Restoran Kampus',
            'Restoran Mini',
            'Bistro Mul',
            'Bistro Pravri',
            'Bistro Riteh',
            'Bistro Pomorac'
        ];

        const detail = panel(
            host,
            names[0],
            L('Jelovnik nije dostupan.', 'Menu unavailable.')
        );

        for (const n of names) {
            const b = btn(
                'restored-item restored-menuca',
                n,
                () => {
                    detail.querySelector('h2').textContent = n;

                    g.querySelectorAll('button').forEach(x => {
                        x.setAttribute(
                            'aria-pressed',
                            String(x === b)
                        );
                    });
                }
            );

            b.setAttribute(
                'aria-pressed',
                String(n === names[0])
            );

            g.append(b);
        }

        for (const [hr, en] of [
            ['Ručak', 'Lunch'],
            ['Večera', 'Dinner']
        ]) {
            const d = panel(detail, L(hr, en));
            const grid = el('div', 'restored-grid');

            for (const t of [
                L('Meni 1', 'Menu 1'),
                L('Meni 2', 'Menu 2'),
                L('Meni 3', 'Menu 3'),
                L('Vege meni', 'Vegetarian menu'),
                L('Slobodna prodaja', 'À la carte')
            ]) {
                item(
                    grid,
                    t,
                    L('Nema podataka', 'No data')
                );
            }

            d.append(grid);
        }

        return;
    }

    /* NOTICEBOARD */

    if (view === 'board') {
        const p = panel(
            host,
            L('Oglasna ploča', 'Noticeboard')
        );

        const r = await boardQuery();

        if (safe()) {
            const g = el('div', 'restored-list');

            p.append(g);
            boardRows(g, r);
        }

        return;
    }

    /* BOOKINGS */

    if (view === 'bookings') {
        const p = panel(
            host,
            L('Moje rezervacije', 'My bookings'),
            L(
                'Prikaz rezervacija praonice i sušilica; ostali moduli slijede.',
                'Laundry and dryer bookings; other modules pending.'
            )
        );

        const r = await bookingsQuery();

        if (safe()) {
            const g = el('div', 'restored-grid');

            p.append(g);
            drawBookings(g, r);
        }

        return;
    }

    /* GYM AND PLAYSTATION */

    if (view === 'gym' || view === 'playstation') {
        const p = panel(
            host,
            name(view),
            L(
                'Trenutna dostupnost prema evidenciji Supabasea.',
                'Current availability from Supabase records.'
            )
        );

        const s = await availability(view);

        if (safe()) {
            item(
                p,
                s.text,
                L(
                    'Operativne radnje još nisu omogućene.',
                    'Operational actions are not enabled yet.'
                )
            );
        }

        if (view === 'gym' && safe()) {
            const q = await rpc(
                'gym_availability',
                { p_date: wall().date }
            );

            if (!safe()) return;

            const g = el('div', 'restored-grid');

            p.append(g);

            if (textResult(
                g,
                q,
                L('Nema rasporeda.', 'No schedule.')
            )) {
                for (const x of q.data) {
                    item(
                        g,
                        clock(x.slot_minute ?? 0),
                        `${x.free_count ?? x.free ?? x.available ?? '—'} ${L('slobodno', 'free')}`
                    );
                }
            }
        }

        return;
    }

    /* SPORTS EQUIPMENT AND BOARD GAMES */

    if (view === 'sports' || view === 'games') {
        const p = panel(
            host,
            name(view),
            L(
                'Inventar iz Supabasea · samo pregled.',
                'Supabase inventory · view only.'
            )
        );

        const r = await rpc(
            'loan_availability',
            { p_activity: view }
        );

        if (!safe()) return;

        const g = el('div', 'restored-grid');

        p.append(g);

        if (textResult(
            g,
            r,
            L(
                'Nema dostupnog inventara.',
                'No inventory available.'
            )
        )) {
            for (const x of r.data) {
                item(
                    g,
                    lang() === 'en'
                        ? (x.name_en || x.name_hr)
                        : x.name_hr,

                    x.stock_confirmed && x.available != null
                        ? L(
                            `${x.available} od ${x.total} dostupno`,
                            `${x.available} of ${x.total} available`
                        )
                        : pending().text
                );
            }
        }

        return;
    }

    /* ISSUE REPORTS */

    if (view === 'issues') {
        const p = panel(
            host,
            L('Prijave problema', 'Issue reports'),
            L(
                'Prikaz postojećih prijava; nove prijave i promjene statusa još nisu povezane.',
                'Existing reports; creation and status changes pending.'
            )
        );

        const r = await query(
            'issue_reports',
            'title,status,created_at',
            q => q
                .order('created_at', { ascending: false })
                .limit(100)
        );

        if (
            safe() &&
            textResult(
                p,
                r,
                L('Nema prijava.', 'No reports.')
            )
        ) {
            for (const x of r.data) {
                item(
                    p,
                    x.title,
                    `${x.status} · ${stamp(x.created_at)}`
                );
            }
        }

        return;
    }

    /* CLOSURES */

    if (view === 'closures') {
        const p = panel(
            host,
            L('Čišćenje i zatvaranja', 'Cleaning and closures')
        );

        const r = await rpc(
            'activity_closure_schedule',
            {
                p_from: wall().date,
                p_through: add(wall().date, 7)
            }
        );

        if (
            safe() &&
            textResult(
                p,
                r,
                L(
                    'Nema zakazanih zatvaranja.',
                    'No scheduled closures.'
                )
            )
        ) {
            for (const x of r.data) {
                item(
                    p,
                    name(x.activity_code || '—'),
                    `${x.reason || x.reason_hr || ''} · ${stamp(x.occurrence_start || x.starts_at)}`
                );
            }
        }

        return;
    }

    /* STUDENT CARD CUSTODY */

    if (view === 'custody') {
        const p = panel(
            host,
            L(
                'Domske iskaznice i razduživanje',
                'Residence cards and returns'
            ),
            L('Samo pregled.', 'View only.')
        );

        const r = await rpc('card_custody_overview');

        if (
            safe() &&
            textResult(
                p,
                r,
                L(
                    'Nema otvorenih zaduženja.',
                    'No outstanding custody records.'
                )
            )
        ) {
            for (const x of r.data) {
                item(
                    p,
                    [x.first_name, x.last_name]
                        .filter(Boolean)
                        .join(' ') ||
                        x.card_number ||
                        L('Zaduženje', 'Custody record'),

                    stamp(x.opened_at)
                );
            }
        }

        return;
    }

    /* STUDENTS */

    if (view === 'students') {
        const p = panel(
            host,
            L('Studenti', 'Students')
        );

        const r = await query(
            'profiles',
            'first_name,last_name,role,active',
            q => q
                .eq('role', 'student')
                .order('last_name')
                .limit(100)
        );

        if (
            safe() &&
            textResult(
                p,
                r,
                L(
                    'Nema dostupnih studentskih profila.',
                    'No student profiles available.'
                )
            )
        ) {
            for (const x of r.data) {
                item(
                    p,
                    x.first_name + ' ' + x.last_name,
                    x.active
                        ? L('Aktivan', 'Active')
                        : L('Neaktivan', 'Inactive')
                );
            }
        }

        return;
    }

    panel(
        host,
        L('U povezivanju', 'Pending'),
        L(
            'Izvorni izgled stranice je sačuvan. Poslovni dio još nije povezan sa Supabaseom.',
            'Original page layout is preserved. The business module is not connected yet.'
        )
    );
}

/* =====================================
   RENDER APPLICATION
===================================== */

async function render(force = false) {
    if (!ready || (refreshing && !force)) return;

    const rid = ++renderId;

    refreshing = true;

    try {
        if (view === 'home') {
            await home();

        } else if (view === 'reception') {
            await reception();

        } else if (view === 'admin') {
            await admin();

        } else if (
            view === 'laundry' ||
            view === 'dryers'
        ) {
            await machinePage();

        } else {
            await modulePage();
        }

    } catch {
        const h =
            $('restored-module') ||
            $('rx-error') ||
            $('status');

        if (h) {
            h.hidden = false;

            h.append(
                el(
                    'p',
                    'restored-muted',
                    L(
                        'Dio podataka nije dostupan.',
                        'Some data is unavailable.'
                    )
                )
            );
        }

    } finally {
        if (rid === renderId) {
            refreshing = false;
        }
    }
}

/* =====================================
   EVENTS
===================================== */

$('restored-retry').onclick = () => {
    if (client || init()) {
        verify();
    }
};

window.addEventListener('dorm-language-change', () => {
    setTheme();

    if (ready) {
        render();
    }
});

window.addEventListener('hashchange', () => {
    if (ready && view === 'admin') {
        render();
    }
});

window.addEventListener('pagehide', () => {
    serial++;
    hide();
});

window.addEventListener('pageshow', e => {
    if (e.persisted && client) {
        verify();
    }
});

document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
        serial++;
        hide();

    } else if (client) {
        verify();
    }
});

/* Refresh data every 60 seconds. */

setInterval(() => {
    if (
        ready &&
        !document.hidden &&
        ['home', 'reception'].includes(view)
    ) {
        render();
    }
}, 60000);

/* Start application. */

if (init()) {
    verify();
}

})();
