import type {
	LivsvarigOffentligAFP,
	Vedtak,
} from '@pensjonskalkulator-frontend-monorepo/types'
import { describe, expect, test } from 'vitest'

import {
	mockOpptjeningKap19,
	mockOpptjeningKap20,
} from '../components/Beregning/__mocks__/opptjening'
import {
	type BeregningResult,
	defaultBeregningFormData,
} from './beregningTypes'
import { mapUtenlandsperiodeListe } from './mapBeregningParams'
import {
	mapBeregningResultToLagreSpec,
	mapPensjonsopptjeningToLagreDto,
} from './mapLagreSimulering'

describe('lagring av livsvarig offentlig AFP', () => {
	const estimertBeskrivelse =
		'AFP-beløpet er estimert av Nav og er ikke en bekreftelse av rett til AFP. I beregningen av alderspensjon er livsvarig AFP tatt med fordi den kan ha betydning for når og hvordan alderspensjonen tas ut. Det er tjenestepensjonsordningen din som beregner og vurderer retten til AFP.'
	const hentetBeskrivelse =
		'AFP-beløpet er hentet fra KLP. I beregningen av alderspensjon er livsvarig AFP tatt med fordi den kan ha betydning for når og hvordan alderspensjonen tas ut. Nav er ikke ansvarlig for beløpene som er hentet fra andre.'
	const beggeVedtakBeskrivelse =
		'I beregningen av alderspensjon er livsvarig AFP tatt med fordi den kan ha betydning for når og hvordan alderspensjonen tas ut. AFP-beløpet ble hentet fra tjenestepensjonsordningen din ved saksbehandling av alderspensjonen din.'
	const apVedtak = {
		harVedtak: true,
		loependeAlderspensjon: {
			grad: 100,
			fom: '2025-05-01',
			uttaksgradFom: '2025-05-01',
			sivilstatus: 'GIFT',
			harGjenlevenderett: false,
			harUtenlandsopphold: false,
		},
	} satisfies Vedtak
	const foersteUtbetaling = {
		alderAar: 65,
		maanedligBeloep: 8347,
		aarligBeloep: 50082,
		afpBeloepKilde: 'NAV_ESTIMERT',
	} satisfies LivsvarigOffentligAFP
	const result: BeregningResult = {
		alderspensjonListe: [],
		opptjeningListe: [],
		vilkaarsproevingsresultat: { erInnvilget: true },
	}
	const afpFormData = {
		...defaultBeregningFormData,
		afp: 'ja_offentlig' as const,
		alderAarUttak: 65,
		alderMdUttak: 0,
		alderAarHeltUttak: 67,
		alderMdHeltUttak: 0,
	}

	test('holder livsvarig offentlig AFP utenfor årsoversikten i brevet', () => {
		const resultatUtenAfp = {
			...result,
			alderspensjonListe: [{ alderAar: 65, beloep: 120000 }],
		}
		const beregning = { ...afpFormData, uttaksgrad: 100 }
		const spec = mapBeregningResultToLagreSpec(
			{
				...resultatUtenAfp,
				livsvarigOffentligAfpListe: [foersteUtbetaling],
			},
			'1964-04-30',
			beregning
		)
		const specUtenAfp = mapBeregningResultToLagreSpec(
			resultatUtenAfp,
			'1964-04-30',
			beregning
		)

		expect(spec.simuleringsinformasjon?.visAfpIAarsoversikt).toBe(false)
		expect(spec.aarligInntektOgPensjonListe).toEqual(
			specUtenAfp.aarligInntektOgPensjonListe
		)
		expect(spec.aarligInntektOgPensjonListe).toContainEqual(
			expect.objectContaining({
				alderspensjon: 120000,
				avtalefestetPensjon: 0,
			})
		)
		expect(spec.afpOffentligLivsvarig?.beloep?.aarligBeloep).toBe(50082)
	})

	test.each([50, 100])(
		'lagrer AP-tidspunkter og månedsbeløp ved %s prosent uttak med livsvarig AFP',
		(uttaksgrad) => {
			const spec = mapBeregningResultToLagreSpec(
				{
					...result,
					livsvarigOffentligAfpListe: [foersteUtbetaling],
					maanedligAlderspensjonForKnekkpunkter: {
						vedGradertUttak: uttaksgrad === 50 ? { beloep: 10000 } : null,
						vedHeltUttak: { beloep: 20000 },
						vedNormertPensjonsalder: { beloep: 25000 },
					},
				},
				'1964-04-30',
				{
					...afpFormData,
					uttaksgrad,
					alderAarHeltUttak: 68,
					alderMdHeltUttak: 2,
				}
			)

			expect(spec.simuleringsinformasjon?.gradertUttakInformasjon).toEqual(
				uttaksgrad === 50
					? {
							alder: { aar: 65, maaneder: 0 },
							uttaksdato: '01.05.2029',
							grad: 50,
						}
					: null
			)
			expect(spec.simuleringsinformasjon?.heltUttakInformasjon).toEqual({
				alder: {
					aar: uttaksgrad === 50 ? 68 : 65,
					maaneder: uttaksgrad === 50 ? 2 : 0,
				},
				uttaksdato: uttaksgrad === 50 ? '01.07.2032' : '01.05.2029',
				grad: 100,
			})
			expect(
				spec.maanedligAlderspensjonForKnekkpunkter?.vedHeltUttak.beloep
			).toBe(20000)
			expect(
				spec.maanedligAlderspensjonForKnekkpunkter?.vedGradertUttak?.beloep
			).toBe(uttaksgrad === 50 ? 10000 : undefined)
			expect(
				spec.simuleringsinformasjon?.normertPensjonsalderPlassering
			).toBeUndefined()
		}
	)

	test.each([
		{ uttaksgrad: 0, utbetaling: foersteUtbetaling },
		{ uttaksgrad: 50, utbetaling: foersteUtbetaling },
		{ uttaksgrad: 100, utbetaling: foersteUtbetaling },
		{
			uttaksgrad: 50,
			utbetaling: {
				...foersteUtbetaling,
				maanedligBeloep: 0,
				aarligBeloep: 0,
			},
		},
		{
			uttaksgrad: 50,
			utbetaling: { ...foersteUtbetaling, maanedligBeloep: null },
		},
		{
			uttaksgrad: 100,
			utbetaling: { ...foersteUtbetaling, maanedligBeloep: undefined },
		},
	])(
		'lagrer AFP-beløp ved uttaksalder ved $uttaksgrad % uttak og månedsbeløp $utbetaling.maanedligBeloep',
		({ uttaksgrad, utbetaling }) => {
			const spec = mapBeregningResultToLagreSpec(
				{
					...result,
					livsvarigOffentligAfpListe: [
						{
							...foersteUtbetaling,
							alderAar: 62,
							maanedligBeloep: 8000,
							aarligBeloep: 96000,
						},
						utbetaling,
						{
							...foersteUtbetaling,
							alderAar: 67,
							maanedligBeloep: 8500,
							aarligBeloep: 102000,
						},
					],
				},
				'1964-04-30',
				{ ...afpFormData, uttaksgrad }
			)

			const forventetUtbetaling = {
				alderAar: utbetaling.alderAar,
				aarligBeloep: utbetaling.aarligBeloep,
				maanedligBeloep: utbetaling.maanedligBeloep ?? 0,
			}
			expect(spec.afpOffentligLivsvarig).toEqual({
				beskrivelse: estimertBeskrivelse,
				beloep: forventetUtbetaling,
			})
		}
	)

	test.each([
		{
			afpBeloepKilde: 'NAV_ESTIMERT' as const,
			tpOrdningNavn: 'KLP',
			beskrivelse: estimertBeskrivelse,
		},
		{
			afpBeloepKilde: 'TP_ORDNING' as const,
			tpOrdningNavn: 'KLP',
			beskrivelse: hentetBeskrivelse,
		},
		{
			afpBeloepKilde: 'VEDTAK' as const,
			tpOrdningNavn: undefined,
			beskrivelse: beggeVedtakBeskrivelse,
		},
	])(
		'lagrer riktig brevtekst og tabellgrunnlag for $afpBeloepKilde',
		({ afpBeloepKilde, beskrivelse, tpOrdningNavn }) => {
			const spec = mapBeregningResultToLagreSpec(
				{
					...result,
					livsvarigAfpTpOrdningNavn: tpOrdningNavn,
					livsvarigOffentligAfpListe: [
						{ ...foersteUtbetaling, afpBeloepKilde },
						{
							...foersteUtbetaling,
							alderAar: 67,
							maanedligBeloep: 8500,
							aarligBeloep: 102000,
						},
					],
				},
				'1964-04-30',
				{ ...afpFormData, uttaksgrad: 50 }
			)

			expect(spec.afpOffentligLivsvarig).toEqual({
				beskrivelse,
				beloep:
					afpBeloepKilde === 'VEDTAK'
						? null
						: {
								alderAar: 65,
								maanedligBeloep: 8347,
								aarligBeloep: 50082,
							},
			})
		}
	)

	test('beholder forbehold om gammel AFP ved tidsbegrenset AFP', () => {
		const spec = mapBeregningResultToLagreSpec(
			result,
			'1962-04-30',
			afpFormData
		)

		expect(spec.simuleringsinformasjon?.forbeholdVisningsvilkaar).toEqual([
			'BEREGNER_GAMMEL_AFP',
			'BEREGNER_AFP_GENERELT',
		])
	})

	test.each([50, 100])(
		'bruker ikke fallback når uttaksalderen mangler ved %s prosent uttak',
		(uttaksgrad) => {
			const spec = mapBeregningResultToLagreSpec(
				{
					...result,
					livsvarigOffentligAfpListe: [
						{
							...foersteUtbetaling,
							alderAar: 62,
							maanedligBeloep: 8347,
							aarligBeloep: 100164,
						},
						{
							...foersteUtbetaling,
							alderAar: 67,
							maanedligBeloep: 8500,
							aarligBeloep: 102000,
						},
					],
				},
				'1964-04-30',
				{
					...defaultBeregningFormData,
					afp: 'ja_offentlig',
					uttaksgrad,
					alderAarUttak: 65,
					alderAarHeltUttak: 67,
				}
			)

			expect(spec.afpOffentligLivsvarig).toBeNull()
		}
	)

	test.each([null, undefined, []])(
		'utelater livsvarig AFP ved AP-vedtak når AFP-listen er %s',
		(livsvarigOffentligAfpListe) => {
			const spec = mapBeregningResultToLagreSpec(
				{ ...result, livsvarigOffentligAfpListe },
				'1964-04-30',
				defaultBeregningFormData,
				undefined,
				undefined,
				undefined,
				apVedtak
			)

			expect(spec.afpOffentligLivsvarig).toBeNull()
		}
	)

	test.each([null, undefined, []])(
		'utelater livsvarig AFP når listen er %s',
		(livsvarigOffentligAfpListe) => {
			const spec = mapBeregningResultToLagreSpec(
				{ ...result, livsvarigOffentligAfpListe },
				'1964-04-30'
			)

			expect(spec.afpOffentligLivsvarig).toBeNull()
		}
	)
})

const privatAfpMedNullKroner = [
	{
		alderAar: 65,
		aarligBeloep: 0,
		kompensasjonstillegg: 0,
		kronetillegg: 0,
		livsvarig: 0,
	},
]
const offentligAfpMedNullKroner = {
	alderAar: 65,
	totaltAfpBeloep: 0,
	tidligereArbeidsinntekt: 0,
	grunnbeloep: 0,
	sluttpoengtall: 0,
	trygdetid: 40,
	poengaarTom1991: 0,
	poengaarFom1992: 0,
	grunnpensjon: 0,
	tilleggspensjon: 0,
	afpTillegg: 0,
	saertillegg: 0,
	afpGrad: 100,
	erAvkortet: false,
	fremtidigePensjonspoeng: 0,
}

test.each([
	{ afp: 'ja_privat', resultat: {}, visAfp: false },
	{ afp: 'ja_offentlig', resultat: {}, visAfp: false },
	{
		afp: 'ja_privat',
		resultat: { privatAfpListe: privatAfpMedNullKroner },
		visAfp: true,
	},
	{
		afp: 'ja_offentlig',
		resultat: { tidsbegrensetOffentligAfp: offentligAfpMedNullKroner },
		visAfp: true,
	},
	{
		afp: 'nei',
		endringAfpPrivat: true,
		resultat: { privatAfpListe: privatAfpMedNullKroner },
		visAfp: true,
	},
	{
		afp: 'nei',
		vedtak: { harVedtak: true, tidsbegrensetOffentligAfpFom: '2025-05-01' },
		resultat: { tidsbegrensetOffentligAfp: offentligAfpMedNullKroner },
		visAfp: true,
	},
	{
		afp: 'nei',
		endringAfpPrivat: true,
		resultat: {},
		visAfp: false,
	},
] satisfies {
	afp: 'ja_privat' | 'ja_offentlig' | 'nei'
	endringAfpPrivat?: boolean
	vedtak?: Vedtak
	resultat: Pick<
		BeregningResult,
		'privatAfpListe' | 'tidsbegrensetOffentligAfp'
	>
	visAfp: boolean
}[])(
	'sender visAfpIAarsoversikt=$visAfp til brevet ved $afp, resultat $resultat, privat AFP-vedtak $endringAfpPrivat og vedtak $vedtak',
	({ afp, endringAfpPrivat, vedtak, resultat, visAfp }) => {
		const spec = mapBeregningResultToLagreSpec(
			{
				...resultat,
				alderspensjonListe: [{ alderAar: 65, beloep: 120000 }],
				opptjeningListe: [],
				vilkaarsproevingsresultat: { erInnvilget: true },
			},
			'1964-04-30',
			{
				...defaultBeregningFormData,
				afp,
				endringAfpPrivat,
				alderAarUttak: 65,
				uttaksgrad: 100,
			},
			undefined,
			undefined,
			undefined,
			vedtak
		)

		expect(spec.simuleringsinformasjon?.visAfpIAarsoversikt).toBe(visAfp)
		expect(spec.aarligInntektOgPensjonListe?.[0]?.avtalefestetPensjon).toBe(0)
	}
)

test('beholder serviceberegnet AFP i årsoversikten i brevgrunnlaget', () => {
	const spec = mapBeregningResultToLagreSpec(
		{
			alderspensjonListe: [],
			opptjeningListe: [],
			vilkaarsproevingsresultat: { erInnvilget: true },
			serviceberegnetAfp: {
				beregnetAfp: { grunnpensjon: 6000, tilleggspensjon: 4000 },
			},
		},
		'1962-04-30',
		{
			...defaultBeregningFormData,
			afp: 'serviceberegning',
			alderAarUttak: 65,
			alderMdUttak: 0,
		}
	)

	expect(spec.simuleringsinformasjon?.visAfpIAarsoversikt).toBe(true)
	expect(spec.aarligInntektOgPensjonListe).toContainEqual(
		expect.objectContaining({ avtalefestetPensjon: 120000 })
	)
})

describe('mapPensjonsopptjeningToLagreDto', () => {
	test('maps the same sorted rows shown in the accrual table', () => {
		expect(mapPensjonsopptjeningToLagreDto(mockOpptjeningKap20, true)).toEqual([
			{
				aarstall: 2024,
				pensjonsgivendeInntekt: 0,
				pensjonspoeng: 0,
				pensjonsbeholdning: 0,
				merknad: '',
			},
			{
				aarstall: 2023,
				pensjonsgivendeInntekt: 0,
				pensjonspoeng: 0,
				pensjonsbeholdning: 0,
				merknad: '',
			},
			{
				aarstall: 2022,
				pensjonsgivendeInntekt: 193192,
				pensjonspoeng: 3.47,
				pensjonsbeholdning: 0,
				merknad: 'Mottak av dagpenger',
			},
			{
				aarstall: 2021,
				pensjonsgivendeInntekt: 278034,
				pensjonspoeng: 3.47,
				pensjonsbeholdning: 501831,
				merknad:
					'Du er godskrevet omsorgsopptjening for ulønnet omsorgsarbeid i dette året',
			},
			{
				aarstall: 2020,
				pensjonsgivendeInntekt: 639932,
				pensjonspoeng: 3.47,
				pensjonsbeholdning: 498943,
				merknad: '',
			},
			{
				aarstall: 2019,
				pensjonsgivendeInntekt: 278034,
				pensjonspoeng: 3.47,
				pensjonsbeholdning: 501831,
				merknad:
					'Pensjonsbeholdningen din ble etablert med virkning 1. januar 2010 i forbindelse med at pensjonsreformen trådte i kraft. Da ble den opptjeningen du hadde i kalenderår frem til og med 2008 (siste år med ferdig skattemelding) summert til en beholdningsstørrelse., Mottak av dagpenger',
			},
		])
	})

	test('omits pension balance for cohorts where the table does not show it', () => {
		const rows = mapPensjonsopptjeningToLagreDto(mockOpptjeningKap19, false)

		expect(rows).toHaveLength(3)
		expect(rows[0]).toMatchObject({
			aarstall: 2022,
			pensjonsgivendeInntekt: 450000,
			pensjonspoeng: 4.12,
			pensjonsbeholdning: null,
		})
	})
})

describe('mapUtenlandsperiodeListe', () => {
	test('preserves the input order when mapping foreign stays', () => {
		const periods = mapUtenlandsperiodeListe([
			{
				landkode: 'DZA',
				arbeidetUtenlands: false,
				fom: '01.01.2020',
				tom: '31.12.2020',
				brukFoedselsdato: false,
			},
			{
				landkode: 'BEL',
				arbeidetUtenlands: false,
				fom: '01.01.2024',
				tom: '31.12.2024',
				brukFoedselsdato: false,
			},
		])

		expect(periods.map(({ fom }) => fom)).toEqual(['2020-01-01', '2024-01-01'])
	})
})
