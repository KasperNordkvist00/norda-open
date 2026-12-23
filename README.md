# Norda Open

Darträknare med gemensam ställning. Vem som helst med gängets länk kan starta en runda, räkna på sin telefon och följa de andra live. Inga konton.

- 101, 301 eller 501 med singel eller double out, 2–10 spelare per runda
- Poäng efter placering: sist får 0, varje placering uppåt ger 1 till
- Turnering på 3, 5, 10, 20 eller fritt antal rundor, plus en topplista med alla vinster och titlar
- En enhet räknar varje runda. Tappar den nätet sparas pilarna där och skickas senare

## Filer
`js/engine.js` regler och tabeller, `js/app.js` gränssnitt och synk, `js/config.js` databasens adress och publika nyckel, `supabase/norda.sql` databasen (eget schema `norda`, nås bara via funktionerna `norda_*`).

Test: `node test/engine.js`
