
import { firebaseConfig } from './firebase-config.js';

const ADMIN_UID = 'tCM5zFK1pEhrzDqtYA6QI64rjPo1';

const $ = id => document.getElementById(id);

const S = [
    ['biologia', 'Biologia', 'bio', '#68e2ac'],
    ['chimica', 'Chimica', 'chem', '#ffb36b'],
    ['fisica', 'Fisica', 'phys', '#8cb5ff']
];

const START = '2026-12-14';
const END = '2027-01-11';
const GOAL = 10;

const days = Array.from({ length: 29 }, (_, i) =>
    new Date(Date.UTC(2026, 11, 14 + i))
        .toISOString().slice(0, 10)
);

const fmt = n => n == null
    ? '—'
    : new Intl.NumberFormat('it-IT', {
        maximumFractionDigits: 2
    }).format(n);

const mean = a => a.length
    ? a.reduce((s, x) => s + x.score, 0) / a.length
    : null;

const dateFmt = (d, long = false) =>
    new Intl.DateTimeFormat('it-IT', {
        timeZone: 'UTC',
        day: 'numeric',
        month: long ? 'long' : 'short',
        ...(long ? { weekday: 'long' } : {})
    }).format(new Date(d + 'T12:00:00Z'));

const actualToday = () => {
    const p = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Europe/Rome',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    }).formatToParts(new Date());

    const v = t => p.find(x => x.type === t).value;

    return `${v('year')}-${v('month')}-${v('day')}`;
};

const today = () => {
    const d = actualToday();
    return d < START ? START : d > END ? END : d;
};

let rows = [];
let user = null;
let profile = null;
let viewUid = null;
let stop = null;
let version = 0;
let ready = false;
let writing = false;
let db, auth, F, A;

const demo =
    new URLSearchParams(location.search).get('demo') === '1';

const demoData = { demo: [], friend: [] };
let demoId = 0;

/* =========================================
   FRASI MOTIVAZIONALI
========================================= */

const quotes = [
    'Anche un piccolo progresso è sempre un progresso.',
    'Non devi essere perfetto. Devi solo continuare.',
    'Ogni errore ti insegna qualcosa per la prossima prova.',
    'La costanza conta più della velocità.',
    'Il coraggio è riprovarci, anche quando sembra difficile.',
    'Le grandi cose iniziano da un piccolo passo.',
    'Non confrontarti con gli altri: guarda quanto sei cresciuto.',
    'Ogni sfida affrontata costruisce la tua fiducia.',
    'Rallenta se serve, ma non dimenticare quanto vali.',
    'La tua forza si vede da come ti rialzi.',
    'Non serve avere tutti i superpoteri: basta non arrendersi.',
    'Oggi hai una nuova occasione per imparare.'
];

const scoreFields = [
    'score-bio',
    'score-chem',
    'score-phys'
];

/* =========================================
   FUNZIONI GENERALI
========================================= */

function makeDemo() {
    for (let i = 0; i < 8; i++) {
        for (let j = 0; j < 3; j++) {
            for (let k = 0; k < j + 2; k++) {

                demoData.demo.push({
                    id: `demo${++demoId}`,
                    day: days[i],
                    subject: S[j][0],
                    score: Math.round(
                        (18 + j * 1.1 + i * .7 +
                            k * .8 + Math.sin(i + k) * 2) * 10
                    ) / 10
                });
            }
        }
    }

    demoData.friend = demoData.demo.map(x => ({
        ...x,
        score: x.score - 2
    }));
}

function el(tag, cls, txt) {
    const e = document.createElement(tag);

    if (cls) e.className = cls;

    if (txt !== undefined) e.textContent = txt;

    return e;
}

function parseScores(raw) {
    const tokens = raw.trim()
        .split(/[;\s]+/)
        .filter(Boolean);

    if (!tokens.length || tokens.length > 200) {
        throw Error(
            'Inserisci da 1 a 200 risultati per salvataggio.'
        );
    }

    return tokens.map(t => {

        if (!/^[+-]?(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(t)) {
            throw Error(`Punteggio non valido: ${t}`);
        }

        const n = Number(t.replace(',', '.'));

        if (!Number.isFinite(n) || Math.abs(n) > 1000000) {
            throw Error('Punteggio fuori intervallo.');
        }

        return n;
    });
}

const editable = () =>
    ready && user && viewUid === user.uid && !writing;

/* =========================================
   TEMA CHIARO / SCURO
========================================= */

function setTheme(theme) {

    document.documentElement.dataset.theme = theme;

    $('theme').textContent =
        theme === 'light' ? '☾ Scuro' : '☀ Chiaro';

    $('theme').setAttribute(
        'aria-label',
        theme === 'light'
            ? 'Attiva tema scuro'
            : 'Attiva tema chiaro'
    );

    try {
        localStorage.setItem('spiderstudy-theme', theme);
    } catch {}

    if (!$('app').hidden) renderChart();
}

let savedTheme = 'dark';

try {
    if (localStorage.getItem('spiderstudy-theme') === 'light') {
        savedTheme = 'light';
    }
} catch {}

setTheme(savedTheme);

$('theme').onclick = () => setTheme(
    document.documentElement.dataset.theme === 'light'
        ? 'dark'
        : 'light'
);

/* =========================================
   DASHBOARD, CALENDARIO E RECORD
========================================= */

function renderExtras(d, todayRows) {

    const countByDay = new Map();

    for (const r of rows) {
        countByDay.set(
            r.day,
            (countByDay.get(r.day) || 0) + 1
        );
    }

    $('totalCount').textContent =
        ready ? String(rows.length) : '—';

    $('goalDays').textContent = ready
        ? String(
            [...countByDay.values()]
                .filter(n => n >= GOAL).length
        )
        : '—';

    $('countdown').textContent = String(
        Math.max(
            0,
            Math.round(
                (
                    new Date(END + 'T00:00:00Z') -
                    new Date(actualToday() + 'T00:00:00Z')
                ) / 86400000
            )
        )
    );

    $('quote').textContent =
        quotes[days.indexOf(today()) % quotes.length];

    /* Obiettivo giornaliero */

    const n = todayRows.length;

    $('goalCount').textContent = ready
        ? String(n) + '/' + GOAL
        : '— / ' + GOAL;

    $('goalHint').textContent = !ready
        ? 'Caricamento…'
        : n >= GOAL
            ? 'Obiettivo raggiunto! 🎉'
            : n === 0
                ? 'Obiettivo: 10 simulazioni'
                : 'Ne mancano ' + (GOAL - n);

    $('goalBar').style.width = ready
        ? Math.min(n / GOAL * 100, 100) + '%'
        : '0%';

    $('goalCount').closest('.dayGoal')
        .classList.toggle('met', ready && n >= GOAL);

    $('entryDay').textContent = dateFmt(d);

    $('quickAdd').hidden =
        !user || user.uid !== viewUid;

    $('statsTitle').textContent =
        user && user.uid !== viewUid
            ? 'Medie complessive'
            : 'Le tue medie';

    /* Calendario interattivo */

    const cal = $('calendar');
    cal.replaceChildren();

    for (const date of days) {

        const c = countByDay.get(date) || 0;

        const classes = [
            'calDay',
            date === d ? 'selected' : '',
            date === actualToday() ? 'today' : '',
            c >= GOAL ? 'done' : c > 0 ? 'partial' : ''
        ].join(' ');

        const b = el('button', classes);
        b.type = 'button';

        const dt = new Date(date + 'T12:00:00Z');

        b.append(
            el('span', '', String(dt.getUTCDate())),
            el('small', '',
                dt.getUTCMonth() === 11 ? 'dic' : 'gen'),
            el('span', 'calCount', ready ? String(c) : '—')
        );

        b.setAttribute(
            'aria-label',
            dateFmt(date, true) + ': ' + c + ' simulazioni'
        );

        b.setAttribute(
            'aria-pressed',
            String(date === d)
        );

        b.onclick = () => setDay(date);

        cal.append(b);
    }

    /* Record personali */

    const root = $('records');
    root.replaceChildren();

    for (const [key, name, cls] of S) {

        const all = rows.filter(r => r.subject === key);

        const best = all.length
            ? all.reduce((a, b) => a.score >= b.score ? a : b)
            : null;

        const r = el('div', 'record');
        const label = el('div', '');

        label.append(
            el('span', cls, name),
            el('small', '',
                best
                    ? dateFmt(best.day, true)
                    : 'Nessuna prova'
            )
        );

        r.append(
            label,
            el('strong', cls, best ? fmt(best.score) : '—')
        );

        root.append(r);
    }
}

$('todayBtn').onclick = () => setDay(today());

/* =========================================
   VISUALIZZAZIONE PRINCIPALE
========================================= */

function render() {

    const d = $('day').value;
    const todayRows = rows.filter(x => x.day === d);
    const count = new Set(rows.map(x => x.day)).size;

    $('progressText').textContent = `${count} / 29`;

    $('progressBar').style.width =
        `${count / 29 * 100}%`;

    $('stats').replaceChildren();
    $('daily').replaceChildren();

    $('dayLabel').textContent = dateFmt(d, true);
    $('day').disabled = writing;

    $('dayCount').textContent =
        `${todayRows.length} prove`;

    $('prev').disabled = d === START;
    $('next').disabled = d === END;

    $('entry').hidden =
        !user || viewUid !== user.uid;

    $('addBtn').disabled = !editable();

    scoreFields.forEach(id => {
        $(id).disabled = writing;
    });

    for (const [key, name, cls] of S) {

        const all = rows.filter(x => x.subject === key);
        const day = todayRows.filter(x => x.subject === key);

        const card = el('div', 'stat ' + cls);

        card.append(
            el('div', 'name', name),
            el('strong', '', fmt(mean(all))),
            el('small', '', `${all.length} simulazioni`)
        );

        $('stats').append(card);

        const section = el('div', 'subjectRow');
        const head = el('div', 'subjectHead');

        head.append(
            el('span', cls, name),
            el('small', '',
                `${day.length} prove · Media ${fmt(mean(day))}`)
        );

        section.append(head);

        const pills = el('div', 'pills');

        for (const r of day) {

            const b = el('button', 'pill', fmt(r.score));

            b.type = 'button';
            b.disabled = !editable();

            if (editable()) {
                b.append(el('span', '', '✎'));
                b.title = 'Modifica o elimina';
                b.onclick = () => edit(r);
            }

            pills.append(b);
        }

        if (!day.length) {
            pills.append(
                el('small', '', 'Nessuna simulazione')
            );
        }

        section.append(pills);
        $('daily').append(section);
    }

    renderExtras(d, todayRows);
    renderHistory();
    renderChart();
}

/* =========================================
   STORICO
========================================= */

function renderHistory() {

    const root = $('history');
    root.replaceChildren();

    const h = el('div', 'historyRow header');

    ['Data', 'Bio', 'Chim', 'Fis'].forEach(x => {
        h.append(el('span', '', x));
    });

    root.append(h);

    for (const d of [...days].reverse()) {

        const a = rows.filter(r => r.day === d);

        if (!a.length) continue;

        const line = el('div', 'historyRow');
        const b = el('button', '', dateFmt(d));

        b.onclick = () => {
            setDay(d);
            $('day').scrollIntoView({
                behavior: 'smooth',
                block: 'center'
            });
        };

        line.append(b);

        for (const [key, , cls] of S) {

            const r = a.filter(x => x.subject === key);
            const cell = el('div', cls, fmt(mean(r)));

            cell.append(
                el('small', '', `${r.length} prove`)
            );

            line.append(cell);
        }

        root.append(line);
    }

    if (!rows.length) {
        root.append(
            el('small', '',
                'Lo storico si popolerà con le prime simulazioni.')
        );
    }
}

/* =========================================
   GRAFICO DELLE MEDIE
========================================= */

function renderChart() {

    const root = $('chart');
    root.replaceChildren();

    if (!rows.length) {
        root.append(el('p', '', 'Nessun dato ancora.'));
        return;
    }

    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');

    svg.setAttribute('viewBox', '0 0 340 166');
    svg.setAttribute('role', 'img');

    svg.setAttribute(
        'aria-label',
        'Grafico delle medie giornaliere per materia'
    );

    const colors = getComputedStyle(document.documentElement);

    const series = S.map(([key, , cls]) => ({

        color: colors.getPropertyValue('--' + cls).trim(),

        points: days.map((d, i) => ({
            i,
            v: mean(
                rows.filter(
                    x => x.day === d && x.subject === key
                )
            )
        })).filter(p => p.v !== null)
    }));

    const vals = series.flatMap(
        x => x.points.map(p => p.v)
    );

    if (!vals.length) {
        root.append(el('p', '', 'Nessun dato nel periodo.'));
        return;
    }

    let min = Math.min(...vals);
    let max = Math.max(...vals);

    if (max === min) {
        min -= 1;
        max += 1;
    } else {
        const padding = (max - min) * .1;
        min -= padding;
        max += padding;
    }

    const x = i => 36 + i * 295 / 28;
    const y = v => 138 - (v - min) / (max - min) * 120;

    function shape(tag, attrs, txt) {

        const e = document.createElementNS(ns, tag);

        Object.entries(attrs).forEach(([k, v]) => {
            e.setAttribute(k, v);
        });

        if (txt !== undefined) e.textContent = txt;

        svg.append(e);

        return e;
    }

    for (let i = 0; i < 4; i++) {

        const v = min + (max - min) * i / 3;
        const yy = y(v);

        shape('line', {
            x1: 36,
            x2: 331,
            y1: yy,
            y2: yy,
            stroke: colors.getPropertyValue('--line').trim(),
            'stroke-dasharray': '3 4'
        });

        shape('text', {
            x: 32,
            y: yy + 3,
            fill: colors.getPropertyValue('--muted').trim(),
            'font-size': 9,
            'text-anchor': 'end'
        }, fmt(v));
    }

    for (const [i, t] of [
        [0, '14 dic'],
        [14, '28 dic'],
        [28, '11 gen']
    ]) {

        shape('text', {
            x: x(i),
            y: 158,
            fill: colors.getPropertyValue('--muted').trim(),
            'font-size': 10,
            'text-anchor':
                i === 0 ? 'start' : i === 28 ? 'end' : 'middle'
        }, t);
    }

    for (const { color, points } of series) {

        if (points.length > 1) {

            shape('polyline', {
                points: points.map(
                    p => `${x(p.i)},${y(p.v)}`
                ).join(' '),
                fill: 'none',
                stroke: color,
                'stroke-width': 2,
                'stroke-linejoin': 'round'
            });
        }

        for (const p of points) {

            const circle = shape('circle', {
                cx: x(p.i),
                cy: y(p.v),
                r: 3,
                fill: color
            });

            const tip = document.createElementNS(ns, 'title');

            tip.textContent =
                dateFmt(days[p.i]) + ': ' + fmt(p.v);

            circle.append(tip);
        }
    }

    root.append(svg);
}

/* =========================================
   GESTIONE DELLE DATE
========================================= */

function setDay(d) {

    if (writing || !days.includes(d)) return;

    $('day').value = d;
    render();
}

$('day').value = demo ? START : today();

$('day').onchange = () => {

    if (!days.includes($('day').value)) {
        $('day').value = today();
    }

    render();
};

$('prev').onclick = () => setDay(
    days[days.indexOf($('day').value) - 1]
);

$('next').onclick = () => setDay(
    days[days.indexOf($('day').value) + 1]
);

/* =========================================
   MESSAGGI ED ERRORI
========================================= */

function showMessage(id, msg) {

    $(id).textContent = msg;
    $(id).classList.remove('success');
}

function errorMsg(e) {

    return ({

        'auth/invalid-credential':
            'Email o password non corretti.',

        'auth/invalid-email':
            'Indirizzo email non valido.',

        'auth/email-already-in-use':
            'Email già registrata: accedi al tuo account.',

        'auth/weak-password':
            'Scegli una password di almeno 6 caratteri.',

        'auth/user-disabled':
            'Account disabilitato.',

        'auth/too-many-requests':
            'Troppi tentativi. Riprova più tardi.',

        'auth/network-request-failed':
            'Connessione non disponibile.',

        'permission-denied':
            'Accesso negato. Controlla profilo e regole Firestore.',

        'unavailable':
            'Servizio non disponibile. Controlla la connessione.'

    })[e.code] || e.message || 'Errore imprevisto.';
}

/* =========================================
   SALVATAGGIO SIMULAZIONI
========================================= */

async function write(fn) {

    if (!editable()) return;

    writing = true;
    render();

    try {

        await fn();

        showMessage('entryMsg', 'Salvataggio completato.');

        $('entryMsg').classList.add('success');

    } catch (e) {

        showMessage('entryMsg', errorMsg(e));

    } finally {

        writing = false;
        render();
    }
}

$('addForm').onsubmit = async e => {

    e.preventDefault();

    if (!editable()) return;

    const day = $('day').value;
    const uid = viewUid;
    const values = [];

    try {

        scoreFields.forEach((id, i) => {

            const raw = $(id).value.trim();

            if (raw) {

                values.push(
                    ...parseScores(raw).map(score => ({
                        day,
                        subject: S[i][0],
                        score
                    }))
                );
            }
        });

        if (!values.length) {
            throw Error('Inserisci almeno un punteggio.');
        }

        if (values.length > 200) {
            throw Error('Massimo 200 punteggi per salvataggio.');
        }

    } catch (err) {

        showMessage('entryMsg', err.message);
        return;
    }

    await write(async () => {

        if (demo) {

            demoData[uid].push(
                ...values.map(v => ({
                    id: 'demo' + (++demoId),
                    ...v
                }))
            );

            rows = [...demoData[uid]];

        } else {

            const batch = F.writeBatch(db);

            for (const v of values) {

                batch.set(
                    F.doc(
                        F.collection(
                            db, 'users', uid, 'simulations'
                        )
                    ),
                    v
                );
            }

            await batch.commit();
        }

        scoreFields.forEach(id => {
            $(id).value = '';
        });
    });
};

/* =========================================
   MODIFICA ED ELIMINAZIONE
========================================= */

async function edit(r) {

    if (!editable()) return;

    const choice = prompt(
        'Modifica il punteggio. Per eliminare la prova, scrivi ELIMINA.',
        String(r.score).replace('.', ',')
    );

    if (choice === null) return;

    const uid = viewUid;
    const del = choice.trim().toUpperCase() === 'ELIMINA';

    let score;

    if (del) {

        if (!confirm('Eliminare questa simulazione?')) return;

    } else {

        try {

            const vals = parseScores(choice);

            if (vals.length !== 1) {
                throw Error('Inserisci un solo punteggio.');
            }

            score = vals[0];

        } catch (e) {

            showMessage('entryMsg', e.message);
            return;
        }
    }

    await write(async () => {

        if (demo) {

            demoData[uid] = del

                ? demoData[uid].filter(x => x.id !== r.id)

                : demoData[uid].map(x =>
                    x.id === r.id ? { ...x, score } : x
                );

            rows = [...demoData[uid]];

        } else {

            const ref = F.doc(
                db, 'users', uid, 'simulations', r.id
            );

            if (del) {
                await F.deleteDoc(ref);
            } else {
                await F.updateDoc(ref, { score });
            }
        }
    });
}

/* =========================================
   ESPORTAZIONE EXCEL / CSV
========================================= */

$('export').onclick = () => {

    const csv = 'Data;Materia;Punteggio\r\n' +

        [...rows]
            .sort((a, b) => a.day.localeCompare(b.day))
            .map(r =>
                `${r.day};${r.subject};${String(r.score).replace('.', ',')}`
            )
            .join('\r\n');

    const url = URL.createObjectURL(
        new Blob(['\ufeff', csv], {
            type: 'text/csv;charset=utf-8'
        })
    );

    const a = el('a');

    a.href = url;
    a.download = 'spider-study.csv';
    a.click();

    setTimeout(() => URL.revokeObjectURL(url), 2000);
};

/* =========================================
   SINCRONIZZAZIONE UTENTI
========================================= */

function selectUser(uid) {

    if (stop) {
        stop();
        stop = null;
    }

    const token = ++version;

    viewUid = uid;
    rows = [];
    ready = false;

    showMessage('entryMsg', '');
    showMessage('readMsg', '');

    $('who').textContent =
        $('person').selectedOptions[0]?.textContent ||
        profile.name;

    $('sync').textContent = 'CARICAMENTO';

    render();

    if (demo) {

        rows = [...demoData[uid]];
        ready = true;

        $('sync').textContent = 'DEMO';

        render();
        return;
    }

    stop = F.onSnapshot(

        F.collection(db, 'users', uid, 'simulations'),

        { includeMetadataChanges: true },

        snap => {

            if (token !== version) return;

            rows = snap.docs.map(d => ({
                id: d.id,
                ...d.data()
            }));

            ready = true;

            $('sync').textContent =

                snap.metadata.hasPendingWrites
                    ? 'IN SALVATAGGIO'

                    : snap.metadata.fromCache
                        ? 'CACHE LOCALE'
                        : 'SINCRONIZZATO';

            render();
        },

        e => {

            if (token !== version) return;

            ready = false;

            $('sync').textContent = 'ERRORE DI LETTURA';

            showMessage('readMsg', errorMsg(e));
            render();
        }
    );
}

$('person').onchange = () => {

    if (writing) {
        $('person').value = viewUid;
        return;
    }

    selectUser($('person').value);
};

function showApp(users) {

    $('login').hidden = true;
    $('app').hidden = false;
    $('logout').hidden = false;
    $('completeProfile').hidden = true;

    $('adminPanel').hidden =
        profile.role !== 'admin';

    $('person').replaceChildren();

    for (const p of users) {

        const o = el(
            'option',
            '',
            p.name + (p.id === user.uid ? ' (tu)' : '')
        );

        o.value = p.id;

        $('person').append(o);
    }

    $('person').value = user.uid;

    selectUser(user.uid);
}

/* =========================================
   AUTENTICAZIONE E REGISTRAZIONE
========================================= */

let registering = false;
let pendingName = '';
let authBusy = false;
let stopPeople = null;
let authEpoch = 0;

function authControls(enabled) {

    $('loginBtn').disabled = !enabled;
    $('toggleRegister').disabled = !enabled;
    $('recover').disabled = !enabled;
}

function mode(reg) {

    registering = reg;

    $('nameLabel').hidden = !reg;
    $('name').required = reg;
    $('registerNotice').hidden = !reg;

    $('authTitle').textContent = reg
        ? 'Crea il tuo account'
        : 'Entra nella tua missione.';

    $('loginBtn').textContent = reg
        ? 'Registrati'
        : 'Accedi alla missione';

    $('toggleRegister').textContent = reg
        ? 'Hai già un account? Accedi'
        : 'Crea account';

    $('password').autocomplete = reg
        ? 'new-password'
        : 'current-password';

    $('password').minLength = reg ? 6 : 1;

    $('recover').hidden = reg;
}

function reset() {

    if (stop) {
        stop();
        stop = null;
    }

    if (stopPeople) {
        stopPeople();
        stopPeople = null;
    }

    ++version;

    ready = false;
    rows = [];
    user = null;
    profile = null;
    viewUid = null;

    $('app').hidden = true;
    $('completeProfile').hidden = true;
    $('login').hidden = false;
    $('logout').hidden = true;

    $('password').value = '';

    scoreFields.forEach(id => {
        $(id).value = '';
    });
}

$('toggleRegister').onclick = () => {

    mode(!registering);
    showMessage('loginMsg', '');
};

$('logout').onclick = async () => {

    if (demo) {
        location.href = location.pathname;
        return;
    }

    if (auth) {

        try {
            await A.signOut(auth);
        } catch (e) {
            showMessage('readMsg', errorMsg(e));
        }
    }
};

function profileName(s) {
    return String(s || '').trim().slice(0, 80);
}

async function saveProfile(current, name) {

    const ref = F.doc(db, 'users', current.uid);

    const p = {
        name,
        role: current.uid === ADMIN_UID ? 'admin' : 'user'
    };

    await F.setDoc(ref, p);

    return p;
}

/* =========================================
   AREA AMMINISTRATORE
========================================= */

async function enter(current, p, epoch) {

    if (
        epoch !== authEpoch ||
        auth.currentUser?.uid !== current.uid
    ) return;

    user = current;

    profile = {
        name: p.name,
        role: current.uid === ADMIN_UID ? 'admin' : 'user'
    };

    showMessage('loginMsg', '');

    showApp([{
        id: user.uid,
        name: profile.name
    }]);

    if (profile.role === 'admin') {

        stopPeople = F.onSnapshot(

            F.collection(db, 'users'),

            snap => {

                if (epoch !== authEpoch) return;

                const chosen = viewUid;

                const people = snap.docs.map(d => ({
                    id: d.id,
                    name: d.data().name || 'Utente'
                })).sort((a, b) =>

                    a.id === current.uid ? -1
                    : b.id === current.uid ? 1
                    : a.name.localeCompare(b.name)
                );

                $('person').replaceChildren();

                for (const p of people) {

                    const o = el(
                        'option',
                        '',
                        p.name +
                        (p.id === current.uid ? ' (tu)' : '')
                    );

                    o.value = p.id;

                    $('person').append(o);
                }

                const next =
                    people.some(p => p.id === chosen)
                        ? chosen
                        : current.uid;

                $('person').value = next;

                if (next !== chosen) {

                    selectUser(next);

                } else {

                    $('who').textContent =
                        $('person').selectedOptions[0]?.textContent ||
                        profile.name;
                }

                showMessage('adminMsg', '');
            },

            e => showMessage('adminMsg', errorMsg(e))
        );
    }
}

/* =========================================
   INIZIALIZZAZIONE FIREBASE
========================================= */

async function boot() {

    if (demo) {

        makeDemo();

        user = { uid: 'demo' };

        profile = {
            name: 'Peter',
            role: 'admin'
        };

        $('demoBanner').hidden = false;

        showApp([
            { id: 'demo', name: 'Peter' },
            { id: 'friend', name: 'Miles' }
        ]);

        return;
    }

    try {

        const sdk = 'https://www.gstatic.com/firebasejs/10.14.1/';

        const I = await import(sdk + 'firebase-app.js');

        A = await import(sdk + 'firebase-auth.js');
        F = await import(sdk + 'firebase-firestore.js');

        const app = I.initializeApp(firebaseConfig);

        auth = A.getAuth(app);
        db = F.getFirestore(app);

        await A.setPersistence(
            auth, A.browserSessionPersistence
        );

        /* Login e registrazione */

        $('loginForm').onsubmit = async e => {

            e.preventDefault();

            if (authBusy) return;

            const email = $('email').value.trim();
            const password = $('password').value;
            const reg = registering;

            pendingName = reg
                ? profileName($('name').value)
                : '';

            if (reg && !pendingName) {

                showMessage(
                    'loginMsg',
                    'Inserisci il tuo nome.'
                );

                return;
            }

            authBusy = true;

            authControls(false);

            showMessage(
                'loginMsg',
                reg ? 'Registrazione in corso…' : 'Accesso in corso…'
            );

            try {

                if (reg) {

                    await A.createUserWithEmailAndPassword(
                        auth, email, password
                    );

                } else {

                    await A.signInWithEmailAndPassword(
                        auth, email, password
                    );
                }

            } catch (err) {

                pendingName = '';

                showMessage('loginMsg', errorMsg(err));
                authControls(true);

            } finally {

                authBusy = false;
            }
        };

        /* Recupero password */

        $('recover').onclick = async () => {

            const email = $('email').value.trim();

            if (!email || !$('email').checkValidity()) {

                showMessage(
                    'loginMsg',
                    'Inserisci prima un indirizzo email valido.'
                );

                return;
            }

            try {

                await A.sendPasswordResetEmail(auth, email);

                showMessage(
                    'loginMsg',
                    'Se l’account esiste, riceverai le istruzioni via email.'
                );

            } catch (e) {

                showMessage('loginMsg', errorMsg(e));
            }
        };

        /* Completamento profilo */

        $('profileForm').onsubmit = async e => {

            e.preventDefault();

            const current = auth.currentUser;
            const epoch = authEpoch;
            const name = profileName($('profileName').value);

            if (!current || !name) return;

            $('profileBtn').disabled = true;

            try {

                const p = await saveProfile(current, name);
                await enter(current, p, epoch);

            } catch (err) {

                showMessage('profileMsg', errorMsg(err));

            } finally {

                $('profileBtn').disabled = false;
            }
        };

        /* Gestione stato autenticazione */

        A.onAuthStateChanged(auth, async current => {

            const epoch = ++authEpoch;

            reset();

            if (!current) {

                pendingName = '';

                mode(false);
                authControls(true);

                return;
            }

            authControls(false);

            try {

                const ref = F.doc(db, 'users', current.uid);
                const snap = await F.getDoc(ref);

                if (epoch !== authEpoch) return;

                let p;

                if (snap.exists()) {

                    p = snap.data();

                } else {

                    const name = current.uid === ADMIN_UID

                        ? 'Simone'

                        : pendingName ||
                            profileName(current.displayName);

                    if (!name) {

                        $('login').hidden = true;
                        $('completeProfile').hidden = false;
                        $('logout').hidden = false;

                        return;
                    }

                    p = await saveProfile(current, name);
                }

                pendingName = '';

                await enter(current, p, epoch);

            } catch (e) {

                if (epoch !== authEpoch) return;

                pendingName = '';

                try {
                    await A.signOut(auth);
                } catch {}

                showMessage('loginMsg', errorMsg(e));
                authControls(true);
            }
        });

    } catch (e) {

        authControls(false);

        showMessage(
            'loginMsg',
            'Impossibile inizializzare Firebase: ' + errorMsg(e)
        );
    }
}

$('loginForm').onsubmit = e => e.preventDefault();

boot();
