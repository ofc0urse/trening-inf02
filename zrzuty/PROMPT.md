# Zadanie: zrzuty ekranu krok po kroku do strony Trening INF.02

Ten plik jest instrukcją dla Claude Code działającego na komputerze właściciela repozytorium.
Strona `Trening-INF02.html` sama pokazuje zrzuty w lekcjach, gdy są wpisane do `zrzuty/manifest.js`.

## Cel

Zrób prawdziwe zrzuty ekranu z maszyn wirtualnych (Windows Server, Windows 10/11, Ubuntu).
Każdy zrzut ma pokazywać jeden krok z lekcji, tak jak robi to uczeń na egzaminie INF.02.
Zrzuty mają być proste i czytelne. Pokazujesz tylko podstawowe czynności z egzaminu, bez zaawansowanych rzeczy.

## Zasady

1. **Zanim pobierzesz duże pliki (obrazy ISO) albo zainstalujesz program, zapytaj właściciela.**
   Potrzebne obrazy:
   - Windows Server 2022 Evaluation (darmowy na 180 dni, Microsoft Evaluation Center),
   - Windows 10 albo 11 Enterprise Evaluation,
   - Ubuntu 24.04 Desktop.
2. Najlepiej użyć VirtualBox, bo `VBoxManage controlvm "<maszyna>" screenshotpng <plik>` robi zrzut **samego ekranu maszyny**. Nie rób zrzutów pulpitu gospodarza: mogą na nim być prywatne rzeczy.
3. Używaj wyłącznie przykładowych danych, takich samych jak w lekcjach:
   - domena `firma.local`, serwer `SERWER`,
   - OU `Biuro`, konta `jkowalski` i `anowak`, grupa `Ksiegowosc`,
   - sieć `192.168.10.0/24`: serwer `.1`, klient `.20`, Ubuntu `.30`, zakres DHCP `.100`–`.150`.
   Nigdy nie wpisuj prawdziwego imienia, maila ani hasła właściciela.
4. Sieć maszyn ustaw na **Sieć wewnętrzna** (`intnet`), żeby się widziały.
5. Klikanie:
   - Jeśli masz narzędzie do sterowania komputerem (computer use), klikaj w oknie maszyny sam.
   - Jeśli nie masz, prowadź właściciela: napisz, co ma kliknąć, poczekaj, aż napisze „gotowe”, i wtedy zrób zrzut przez `VBoxManage`.
6. Interfejs systemu ma być **po polsku**, bo arkusze CKE są po polsku. Jeśli obraz jest angielski, doinstaluj polski pakiet językowy albo zapytaj właściciela.
7. Okno, które pokazujesz, ma być na wierzchu. Zrzut rób w chwili, gdy widać to, co opisuje krok, np. otwarte menu po prawym kliknięciu albo wypełniony formularz.

## Format plików

- Zapisuj PNG, potem zamień na WebP: szerokość najwyżej 1280 px, jakość 80. Możesz użyć `cwebp -q 80 -resize 1280 0` albo Pillow.
- Ścieżki: `zrzuty/<id-lekcji>/NN.webp`, np. `zrzuty/ad/01.webp`.
- Wszystkie zrzuty razem powinny ważyć najwyżej 30 MB.
- Wpisz każdy zrzut do `zrzuty/manifest.js`. Opis kroku ma być krótki, po polsku, w tym samym stylu co lekcja:

```js
window.ZRZUTY = {
  "ad": [
    ["ad/01.webp", "Menedżer serwera → Zarządzaj → Dodaj role i funkcje"],
    ["ad/02.webp", "Zaznacz Usługi domenowe Active Directory → Instaluj"]
  ],
  "dhcp": [
    ["dhcp/01.webp", "…"]
  ]
};
```

## Lista zrzutów (kolejność = kolejność kroków)

### `ad`: Active Directory
1. Ustawienia IPv4 serwera (`ncpa.cpl`): adres 192.168.10.1, maska, DNS 127.0.0.1 albo 192.168.10.1
2. Menedżer serwera → Zarządzaj → Dodaj role i funkcje
3. Zaznaczona rola Usługi domenowe Active Directory
4. Żółta flaga → Podnieś poziom tego serwera do kontrolera domeny
5. Dodaj nowy las: `firma.local`
6. Hasło DSRM
7. `dsa.msc`: prawy klik na domenę → Nowy → Jednostka organizacyjna → Biuro
8. Nowy użytkownik w Biuro: jkowalski (okno z imieniem, nazwiskiem i loginem)
9. Okno hasła: odznaczone „musi zmienić hasło”, zaznaczone „Hasło nigdy nie wygasa”
10. Nowa grupa Ksiegowosc: Globalna, Zabezpieczenia
11. Grupa → karta Członkowie z dodanym jkowalski
12. Konto → karta Konto → Godziny logowania (pn–pt 8–16)
13. Klient: `sysdm.cpl` → Zmień → Domena firma.local
14. Klient: ekran logowania jako `FIRMA\jkowalski`

### `dhcp`
1. Dodaj role → Serwer DHCP
2. Flaga → Ukończ konfigurację DHCP
3. `dhcpmgmt.msc` → IPv4 → Nowy zakres
4. Zakres 192.168.10.100–150, maska 255.255.255.0
5. Wykluczenia .120–.125
6. Router (brama) 192.168.10.1
7. Serwer DNS 192.168.10.1
8. Rezerwacja: adres .110 i MAC klienta
9. Klient: `ipconfig /all` z adresem z DHCP

### `dns`
1. `dnsmgmt.msc`: drzewo stref
2. Nowa strefa wyszukiwania wstecznego, identyfikator 192.168.10
3. Nowy host (A): www → 192.168.10.1, zaznaczone „Utwórz skojarzony rekord PTR”
4. Nowy alias (CNAME): intranet → www.firma.local
5. Klient: `nslookup intranet.firma.local`

### `gpo`
1. `gpmc.msc`: prawy klik na Biuro → Utwórz obiekt GPO w tej domenie i połącz go tutaj
2. Edytor GPO: Konfiguracja użytkownika → Zasady → Szablony administracyjne → Panel sterowania
3. „Zabroń dostępu do Panelu sterowania…” → Włączone
4. Gdzie jest Tapeta pulpitu (Pulpit → Pulpit)
5. Zasady haseł w Default Domain Policy
6. Klient: `gpupdate /force` i `gpresult /r`

### `pliki-profile`
1. Folder C:\Dane → Udostępnianie zaawansowane
2. Karta Zabezpieczenia → dodana grupa z uprawnieniem Modyfikacja
3. Udziały profile$ i domowe$
4. `dsa.msc` → anowak → karta Profil: ścieżka `\\SERWER\profile$\%username%`, H: → `\\SERWER\domowe$\%username%`
5. Właściwości dysku → Przydział (limit)

### `role`: IIS
1. Dodaj role → Serwer sieci Web (IIS)
2. `inetmgr` → Witryny → Dodaj witrynę: C:\www, port 8080
3. Przeglądarka na kliencie: `http://192.168.10.1:8080`

### `win-siec`
1. `ncpa.cpl` → karta → Protokół internetowy w wersji 4 → Właściwości z adresem 192.168.10.20
2. `ipconfig /all`
3. `ping 192.168.10.1`

### `ntfs`
1. Właściwości folderu → Zabezpieczenia → Edytuj
2. Dodana grupa z zaznaczoną Modyfikacją
3. Udostępnianie zaawansowane → Uprawnienia
4. Klient: `\\SERWER\Projekty` w Eksploratorze

### `win-instalacja`
1. `diskmgmt.msc`: prawy klik na nieprzydzielone miejsce → Nowy wolumin prosty
2. Rozmiar 20480 MB
3. Litera E, NTFS, etykieta DANE
4. `lusrmgr.msc` → Nowy użytkownik

### `kopie`
1. `sysdm.cpl` → Ochrona systemu → Utwórz punkt przywracania
2. `robocopy C:\Dane E:\Kopia /E` w wierszu poleceń

### Linux (terminal Ubuntu, duża czcionka, jasny motyw)
- `linux-start`: `pwd`, `ls -l`, `mkdir`, `cd`
- `linux-konta`: `sudo adduser jan`, `sudo groupadd biuro`, `sudo usermod -aG biuro jan`, `id jan`
- `linux-prawa`: `chmod 754 skrypt.sh` i `ls -l`
- `linux-siec`: plik netplan w `nano`, `sudo netplan apply`, `ip a`
- `linux-uslugi`: `sudo apt install openssh-server`, `systemctl status ssh`

Jeśli któregoś kroku nie da się zrobić, pomiń go i napisz o tym w opisie pull requesta.

## Sprawdzenie i wysłanie

1. Otwórz lokalnie `Trening-INF02.html#nauka/ad` w przeglądarce. Pod treścią lekcji musi być sekcja „Krok po kroku na zrzutach” z obrazkami.
2. Utwórz gałąź `zrzuty` od gałęzi, na której jest ten plik.
3. Zrób commit tylko z `zrzuty/` i wypchnij gałąź.
4. Otwórz pull request do tej samej gałęzi bazowej i daj właścicielowi link. Właściciel scali go sam.
