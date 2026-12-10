// Klucze oceniania praktyki INF.02: rezultaty i kryteria 0/1, próg 75%.
// Układ odtworzony z zasad oceniania CKE (INF.02-01-26.06-SG), przez własne badania właściciela strony.
// Treść kryteriów jest skrócona. Podział rezultatu R6 na osiem pozycji jest przybliżony, sprawdź go z oryginałem.
// Format: id arkusza → { nazwa, rezultaty: [[nazwa rezultatu, [kryteria...]], ...] }
window.CKE_KLUCZE = {
  "inf02-2026-06-01": {
    nazwa: "czerwiec 2026, zadanie 01 (dysk, udział DRUGI, drukarka)",
    rezultaty: [
      ["R1 Montaż dysku i połączenie urządzeń", [
        "Dysk zamontowany stabilnie",
        "Podłączony przewód sygnałowy i zasilający",
        "Urządzenia połączone według schematu"
      ]],
      ["R2 Diagnostyka w Linuksie", [
        "Nazwa i wersja systemu w tabeli 3, zgodne ze zrzutem",
        "Model procesora w tabeli 3, zgodny ze zrzutem",
        "Rozmiar RAM w tabeli 3, zgodny ze zrzutem",
        "Maksymalna rozdzielczość monitora w tabeli 3, zgodna ze zrzutem",
        "Ocena pod program CAD z uzasadnieniem opartym na odczytach",
        "Zrzuty zapisane w katalogu LINUX na pendrive Egzamin-x"
      ]],
      ["R3 Ruter i przełącznik", [
        "Ruter: LAN 192.168.16.1/24",
        "Ruter: serwer DHCP włączony",
        "Ruter: zakres 192.168.16.12 do 192.168.16.20",
        "Ruter: rezerwacja .12 dla karty LANZ serwera (właściwy MAC)",
        "Przełącznik: 192.168.0.32/24 i brama 192.168.0.X (adres na VLAN 2)",
        "Przełącznik: VLAN 2 na portach 1 do 3, bez tagowania",
        "Przełącznik: VLAN 4 na porcie 4, bez tagowania"
      ]],
      ["R4 Serwer Windows", [
        "LANZ: nazwa połączenia i adres 192.168.16.12 z DHCP po odświeżeniu",
        "LANW: nazwa połączenia i 192.168.0.X/24 bez bramy i DNS",
        "Drukarka sieciowa 192.168.0.200, port TCP/IP w trybie RAW",
        "Strona testowa wydrukowana",
        "Udział stacji zmapowany jako K:",
        "K: zmapowany dla konta Administrator",
        "Ping do rutera",
        "Ping do drukarki",
        "Ping do przełącznika",
        "Ping do stacji"
      ]],
      ["R5 Stacja robocza Windows", [
        "LAN2: nazwa, 192.168.0.33/24, brama i DNS wskazują LANW serwera",
        "Jedna partycja NTFS na całym dysku",
        "Litera M: i etykieta DANE",
        "Udział DRUGI",
        "Udział DRUGI: pełne uprawnienia udziału tylko dla grupy Administratorzy",
        "Udział DRUGI: pełne zabezpieczenia NTFS tylko dla grupy Administratorzy",
        "Konto lokalne TESTY z hasłem z arkusza w grupie Administratorzy"
      ]],
      ["R6 Kosztorys", [
        "Plik KOSZTORYS zapisany na pendrive, osiem kolumn według wzoru",
        "Tylko pozycje z tabeli 2, zestaw pod Intel (płyta i procesor Socket 1151, DDR4, zasilacz ATX)",
        "System Windows 11 Pro (do domeny AD)",
        "VAT i cena brutto liczone formułami",
        "Wartości liczone formułami i suma funkcją SUMA",
        "Rabat 10% gdy suma brutto wynosi co najmniej 2000 zł, inaczej 0, przez funkcję warunkową",
        "Wiersz Do zapłaty",
        "Format walutowy z zł"
      ]],
      ["Przebieg pracy", [
        "Dysk montowany przy odłączonym zasilaniu jednostki",
        "Użyta opaska antystatyczna",
        "Stanowisko uporządkowane po pracy"
      ]]
    ]
  }
};
