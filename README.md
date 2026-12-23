# Norda Open

Darträknare med gemensam ställning. Vem som helst med gängets länk kan spela en match när som helst, räkna på sin telefon och följa de andra live. Inga konton.

- 101, 301 eller 501 med singel eller double out, 2–10 spelare per match
- Set och legs (bäst av 1, 3 eller 5) för matcher mellan två
- Träffbild per spelare: en darttavla där mörkare fält har fler träffar
- Topplista med allas vinster och poäng i alla matcher
- Slå in varje pil med dubbel och trippel, eller hela kastets summa
- Valfri turnering på 3, 5, 10 eller 20 matcher med poäng efter placering
- En enhet räknar varje match. Tappar den nätet sparas pilarna där och skickas senare

## Filer
`js/engine.js` regler och tabeller, `js/app.js` gränssnitt och synk, `js/config.js` databasens adress och publika nyckel, `supabase/norda.sql`, `norda_2.sql`, `norda_3.sql` och `norda_4.sql` i ordning databasen (eget schema `norda`, nås bara via funktionerna `norda_*`).

Test: `node test/engine.js`

Höj `?v=` i `index.html` när filerna ändras, så att telefonerna hämtar den nya versionen.
