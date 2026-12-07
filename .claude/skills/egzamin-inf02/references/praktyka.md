# Część praktyczna INF.02: jak układać zadania i jak oceniać

Źródło: analiza arkuszy i zasad oceniania CKE z lat 2021–2026 w `docs/analiza-inf02.md` (tam są linki). Gotowe zadania z rozwiązaniem krok po kroku daje `baza.mjs lab`.

## Jak to wygląda na egzaminie

- 150 minut, jedno stanowisko: serwer (Windows Server albo Linux), stacja robocza, ruter, przełącznik zarządzalny, czasem drukarka sieciowa i elementy do okablowania.
- Arkusz ma treść zadania i załączniki (schemat sieci, tabele do wypełnienia). Wyniki zapisuje się w plikach i na zrzutach ekranu w folderze wskazanym w treści.
- Ocenia się według „Zasad oceniania”. Są tam rezultaty R.1, R.2… i każdy ma kryteria 0/1. Dochodzi ocena przebiegu (BHP, porządek).
- Niektóre rzeczy egzaminator sprawdza na żywo: okablowanie i ping po **zgłoszeniu gotowości**. Jeśli uczeń nie zgłosi, nie dostanie punktów.
- Zdaje się od 75%, więc jeden pominięty rezultat zwykle oznacza oblany egzamin.

## Elementy, które naprawdę były w arkuszach

| Element | Przykład z arkusza |
|---|---|
| Okablowanie | wtyk 8P8C albo keystone według T568B; żyły najwyżej 25 mm poza płaszczem, pary rozkręcone najwyżej na 13 mm; podłączenie według schematu |
| Sprzęt | montaż albo rozbudowa RAM; diagnostyka z tabelą (CPU-Z, GPU-Z, CrystalDiskInfo, smartctl); wpis „brak danych”, gdy program czegoś nie pokazuje |
| Ruter przez WWW | WAN 90.0.0.3/28, brama 90.0.0.2, DNS; LAN 10.10.0.1/24; DHCP .2–.20; rezerwacja po MAC |
| Przełącznik | adres IP przełącznika; VLAN 23 o nazwie VLAN23, porty 2–3 untagged; VLAN 101/102 w trybie dostępu |
| Windows Server | nazwa, statyczny IP; AD DS, domena (np. inf02.local), dwie OU, użytkownicy i grupy; dołączenie stacji; DHCP (zakres, wykluczenia, opcje 003/006, autoryzacja); DNS (rekord A); IIS na porcie 8080 z C:\www; udział i profil mobilny; przydziały dyskowe |
| Linux | grupa z GID 2222, użytkownik z UID 7777, katalog domowy, powłoka /bin/sh, hasło; netplan i `netplan try` albo `netplan apply`; chmod i chown; polecenia wpisane do tabeli |
| Stacja Windows | adres IP, nazwa, konto lokalne z opcjami, partycje, dołączenie do domeny, limity dyskowe, WSL |
| Kosztorys | arkusz kalkulacyjny według wzoru, wartość = ilość × cena, roboczogodziny formułą, suma funkcją SUMA |

Adresacja jest celowo nietypowa: /25, /27, /28, publiczny WAN. Przy układaniu zadania licz maskę, bramę i zakres DHCP sam i sprawdź, czy wszystko leży w tej samej podsieci.

## Szablon zadania

```
Firma XYZ. Sieć: 172.16.40.0/27. Ruter LAN: pierwszy adres. Serwer: drugi adres. Stacja: z DHCP.

Zadanie 1. Okablowanie: wykonaj kabel prosty T568B …, podłącz według schematu, zgłoś gotowość.
Zadanie 2. Ruter: WAN 90.0.0.3/28, brama ostatni adres hosta tej sieci, DNS 8.8.8.8 …
Zadanie 3. Serwer Windows: nazwa, IP, AD DS, domena, OU, użytkownik z parametrami …
Zadanie 4. Stacja: … dołącz do domeny, zaloguj się jako …
Zadanie 5. Linux: … polecenia wpisz do tabeli w pliku …
Zadanie 6. Dokumentacja: zrzuty ekranu o nazwach … w folderze …
```

Dawaj konkretne nazwy, hasła, numery UID/GID, porty i ścieżki, tak jak arkusz. Zadanie ma się dać zrobić w 150 minutach: 4–6 zadań, razem 25–40 kryteriów.

## Jak pisać kryteria (trzymasz je u siebie)

Każde kryterium sprawdza **jedną** rzecz, którą da się zobaczyć:

- R.3.1 Serwer ma nazwę SRV-INF02.
- R.3.2 Serwer ma adres 172.16.40.2/27 i DNS 127.0.0.1.
- R.3.3 Serwer jest kontrolerem domeny inf02.local.
- R.3.4 W domenie są OU Biuro i Serwis.
- R.3.5 Konto jkowal jest w OU Biuro, hasło nie wygasa, logowanie 7–15.

Nie łącz dwóch rzeczy w jednym kryterium, z wyjątkiem zapisu, który CKE ocenia razem (np. adres i maska).

## Jak oceniać

- 0 albo 1, bez połówek i bez „prawie”. Literówka w nazwie, haśle, adresie MAC czy nazwie pliku = 0.
- Liczy się to, co działa i co widać w dowodzie (zrzut, wynik polecenia, tabela). Gdy uczeń tylko opisuje, a dowodu nie ma, zapytaj o niego. Bez dowodu kryterium dostaje 0.
- Rozwiązanie inne niż w kryteriach, nawet poprawne, ocenia się według kryteriów.
- Na końcu: punkty, procent, czy zdane (75%), a dla każdego 0 poprawne polecenie albo ścieżka w GUI.

## Gdzie najczęściej tracą punkty

- brak zrzutu, zła nazwa pliku albo folderu, pominięty podpunkt;
- niezgłoszone okablowanie albo ping;
- zmiana adresu LAN rutera i utrata dostępu do panelu (trzeba zmienić adres stacji i wejść ponownie);
- literówka w MAC przy rezerwacji DHCP; nieautoryzowany serwer DHCP albo nieaktywny zakres;
- DNS serwera ustawiony na zewnętrzny zamiast 127.0.0.1 przed instalacją AD;
- tabulatory albo złe wcięcia w netplan;
- `useradd` zamiast `usermod -aG` przy dopisywaniu do grupy;
- zapora Windows blokująca ping (reguła „Żądanie echa ICMPv4-In”);
- konfiguracja, która działała, ale przestała przed oceną (np. po restarcie, bo zmiana była tylko tymczasowa).
