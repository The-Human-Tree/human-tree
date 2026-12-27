import { test } from 'node:test'
import assert from 'node:assert/strict'
import { gedDate, gedText, parseGedcom } from '../shared/gedcom.ts'
test('reads the dates other programs write', () => {
  for (const [t, v] of Object.entries({
    '12 FEB 1809': '1809-02-12', 'FEB 1809': '1809-02', '1809': '1809', 'ABT 1850': 'about 1850', 'BEF 3 MAR 1850': 'about 1850', 'BET 1850 AND 1860': 'about 1855', 'FROM 1850 TO 1853': 'about 1852', 'BET 1 JAN 1850 AND 3 FEB 1850': 'about 1850',
    '11 FEB 1731/32': '1732-02-11', '@#DJULIAN@ 25 DEC 1700': '1700-12-25', '@#DGREGORIAN@ 25 DEC 1700': '1700-12-25', '44 B.C.': '-44', '15 MAR 44 BC': '-0044-03-15', 'INT 1850 (from the gravestone, 1999)': '1850', '5 OCT 0950': '0950-10-05',
    '@#DFRENCH R@ 1 VEND 1': '1792-09-22', '@#DFRENCH R@ 18 BRUM 8': '1799-11-09', '@#DFRENCH R@ 9 THER 2': '1794-07-27', '@#DFRENCH R@ 11 NIVO 14': '1806-01-01',
    '@#DHEBREW@ 1 TSH 5760': '1999-09-11', '@#DHEBREW@ 15 NSN 5784': '2024-04-23', '@#DHEBREW@ 5 IYR 5708': '1948-05-14', '@#DHEBREW@ 14 ADS 5784': '2024-03-24', '@#DHEBREW@ 14 ADR 5783': '2023-03-07', '@#DHEBREW@ 14 ADS 5783': '2023-03-07',
  })) assert.equal(gedDate(t).date, v, t)
  for (const t of ['', '(unknown)', '@#DROMAN@ 5 IDES 1000', '@#DFRENCH R@ 1 VEND 99', 'UNKNOWN']) assert.equal(gedDate(t).date, null, t)
})
const file = (...l: string[]) => ['0 HEAD', '1 CHAR UTF-8', ...l, '0 TRLR'].join('\r\n')
test('reads long notes, split lines and unusual people', () => {
  const g = parseGedcom(file('0 @I1@ INDI', '1 NAME Ada /Lovelace/', '2 GIVN Ada', '1 NOTE First line', '2 CONT 1 BIRT', '2 CONT 2 DATE 1700', '1 OCCU Mathema', '2 CONC tician', '1 BIRT', '2 DATE 10 DEC 1815', '3 NOTE @N1@', '0 @I2@ INDI', '1 NAME', '2 GIVN Ralph', '2 SURN King', '1 DEAT N', '0 @N1@ NOTE Something', '1 CONT more', '0 @F1@ FAM', '1 HUSB @I2@', '1 WIFE @I1@', '1 CHIL @I9@'))
  const [a, b] = g.people; assert.deepEqual([a.name, a.occupation, a.birthDate, a.deceased], ['Ada Lovelace', 'Mathematician', '1815-12-10', false]); assert.deepEqual([b.name, b.deceased], ['Ralph King', false]); assert.deepEqual(g.links, [{ type: 'S', a: '@I2@', b: '@I1@' }])
})
test('reads the usual encodings', () => {
  const t = file('0 @I1@ INDI', '1 NAME José /Müller/'), u16 = new Uint8Array(new Uint16Array([0xfeff, ...[...t].map(c => c.charCodeAt(0))]).buffer), latin = Uint8Array.from([...t].map(c => c.charCodeAt(0)))
  for (const b of [new TextEncoder().encode(t), u16, latin]) assert.equal(parseGedcom(gedText(b)).people[0].name, 'José Müller')
})
