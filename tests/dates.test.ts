import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readDate, yearOf } from '../shared/dates.ts'
const now = new Date(2026, 11, 27)
test('reads dates the way people write them', () => {
  for (const [t, v] of Object.entries({ '1996': '1996', '1996-04-11': '1996-04-11', '1996-4': '1996-04', '11 April 1996': '1996-04-11', 'April 11, 1996': '1996-04-11', '11th apr 1996': '1996-04-11', '11-apr-1996': '1996-04-11', 'Sept 1884': '1884-09', '25/12/1900': '1900-12-25', '12/25/1900': '1900-12-25', '4.4.1996': '1996-04-04', '04/1996': '1996-04', '19960411': '1996-04-11', 'c. 1850': 'about 1850', 'c1850': 'about 1850', 'around 1850': 'about 1850', '~1850': 'about 1850', '1850s': 'about 1850', '44 BC': '-44', '15 March 44 BC': '-0044-03-15', 'c. 551 BC': 'about -551', 'AD 44': '44', '800': '800', '29 Feb 1996': '1996-02-29', '1 may 1900': '1900-05-01', '27 Dec 2026': '2026-12-27' })) assert.equal(readDate(t, now).value, v, t)
  assert.equal(readDate('  ').value, null)
})
test('asks when the day and month could be swapped', () => { for (const t of ['11-04-1996', '11/4/1996', '11.04.1996']) assert.deepEqual(readDate(t, now).choices, ['1996-04-11', '1996-11-04'], t) })
test('explains what is wrong', () => { for (const [t, e] of Object.entries({ '96': /four digits/, '11/04/96': /four digits/, '31 April 1996': /30 days/, '29 Feb 1995': /28 days/, '2099': /future/, '28 Dec 2026': /future/, '11 April': /year/, 'last week': /not recognized/, '13/13/1996': /not recognized/, 'march': /not recognized/ })) assert.match(readDate(t, now).error ?? 'none', e, t) })
test('takes the year from any stored date', () => { assert.deepEqual(['1996-04-11', 'about -551', '-44', '44', '-0044-03-15'].map(yearOf), [1996, -551, -44, 44, -44]) })
