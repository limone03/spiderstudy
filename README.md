# SpiderStudy — versione con registrazione autonoma

## Pubblicazione
Il progetto Firebase è già configurato nel file firebase-config.js. Non contiene password. Il file firestore.rules è una copia equivalente delle regole pubblicate nella console Firebase: caricarlo su GitHub non le pubblica su Firebase.

1. Crea un repository GitHub pubblico chiamato `spiderstudy` (GitHub Free).
2. Estrai lo ZIP e carica i cinque file `index.html`, `app.js`, `style.css`, `firebase-config.js`, `spider.svg` alla radice del repository. Non caricare lo ZIP.
3. In Settings > Pages, scegli Deploy from a branch, main, / (root), Save.
4. In Firebase > Authentication > Impostazioni > Domini autorizzati, aggiungi il dominio `TUO-USERNAME.github.io` (senza https o percorso), utile anche per il recupero password.
5. Apri il link pubblicato da GitHub Pages. Accedi con il tuo account Firebase esistente. Il profilo amministratore Simone verrà creato automaticamente al primo accesso.
6. In una finestra privata, crea un account di prova. Inserisci più punteggi per materia, verifica medie e storico, esci e accedi nuovamente. Verifica dall'account amministratore la visibilità del profilo e dei risultati; verifica che l'utente di prova non possa leggere o modificare i dati degli altri (anche con il simulatore regole Firebase).

## Utilizzo
Ogni utente crea il suo account con nome, email e password. Chiunque raggiunga il sito può registrarsi: non è presente una procedura di approvazione. I risultati sono accessibili al proprietario e all'amministratore, come indicato nella registrazione. L'amministratore può consultare gli altri profili, non modificarne i punteggi. Il sito mantiene la sessione nella scheda del browser fino alla chiusura o al logout.

Per registrare più punteggi usa il punto e virgola, spazi o righe separate; virgola o punto come decimale. Le medie si calcolano sulle singole prove. Il periodo è 14/12/2026–11/01/2027. La modalità demo (?demo=1) usa solo dati fittizi, non Firebase.

Non inserire chiavi di servizio o password nel repository. La configurazione client Firebase è pubblica per progettazione; la protezione dei dati dipende dalle regole Firestore. Mantieni Spark e non attivare Blaze. Il sito non è ancora stato collaudato sul progetto Firebase reale.
