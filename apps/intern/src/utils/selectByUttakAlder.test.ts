import { describe, expect, test } from 'vitest'

import { selectByUttakAlder } from './selectByUttakAlder'

describe('selectByUttakAlder', () => {
	const first = { alderAar: 62, maanedligBeloep: 8000 }
	const at65 = { alderAar: 65, maanedligBeloep: 0 }
	const at67 = { alderAar: 67, maanedligBeloep: 8500 }
	const liste = [first, at65, at67]

	test('velger beløp ved uttaksalder, også når beløpet er 0', () => {
		expect(
			selectByUttakAlder({
				liste,
				heltUttakAar: 67,
				gradertUttakAar: 65,
			})
		).toEqual({ vedHeltUttak: at67, vedGradertUttak: at65 })
	})

	test('returnerer null kun for manglende uttaksalder', () => {
		expect(
			selectByUttakAlder({
				liste,
				heltUttakAar: 68,
				gradertUttakAar: 65,
			})
		).toEqual({ vedHeltUttak: null, vedGradertUttak: at65 })
		expect(
			selectByUttakAlder({
				liste,
				heltUttakAar: 67,
				gradertUttakAar: 64,
			})
		).toEqual({ vedHeltUttak: at67, vedGradertUttak: null })
	})

	test('returnerer null når begge uttaksaldre mangler', () => {
		expect(
			selectByUttakAlder({ liste, heltUttakAar: 68, gradertUttakAar: 64 })
		).toEqual({ vedHeltUttak: null, vedGradertUttak: null })
	})

	test('utelater gradert beløp når gradert uttak ikke er valgt', () => {
		expect(selectByUttakAlder({ liste, heltUttakAar: 67 })).toEqual({
			vedHeltUttak: at67,
			vedGradertUttak: null,
		})
	})

	test.each([null, undefined, []])('håndterer tom liste %s', (tomListe) => {
		expect(
			selectByUttakAlder({
				liste: tomListe,
				heltUttakAar: 67,
				gradertUttakAar: 65,
			})
		).toEqual({ vedHeltUttak: null, vedGradertUttak: null })
	})
})
