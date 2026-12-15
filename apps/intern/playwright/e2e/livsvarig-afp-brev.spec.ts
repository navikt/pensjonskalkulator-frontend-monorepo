import { expect, test } from '@playwright/test'

import { mockApi } from '../utils/mock'
import {
	API_URLS,
	MOCK_FILES,
	fillMainFormFields,
	setupDefaultMocks,
} from '../utils/test-helpers'

const estimertBeskrivelse =
	'AFP-beløpet er estimert av Nav og er ikke en bekreftelse av rett til AFP. I beregningen av alderspensjon er livsvarig AFP tatt med fordi den kan ha betydning for når og hvordan alderspensjonen tas ut. Det er tjenestepensjonsordningen din som beregner og vurderer retten til AFP.'
const hentetBeskrivelse =
	'AFP-beløpet er hentet fra KLP. I beregningen av alderspensjon er livsvarig AFP tatt med fordi den kan ha betydning for når og hvordan alderspensjonen tas ut. Nav er ikke ansvarlig for beløpene som er hentet fra andre.'
const spkBeskrivelse =
	'AFP-beløpet er hentet fra Statens pensjonskasse. I beregningen av alderspensjon er livsvarig AFP tatt med fordi den kan ha betydning for når og hvordan alderspensjonen tas ut. Nav er ikke ansvarlig for beløpene som er hentet fra andre.'
const foersteUtbetaling = {
	alderAar: 65,
	maanedligBeloep: 8347,
	aarligBeloep: 100164,
}
const loependeAlderspensjon = {
	grad: 20,
	fom: '2025-05-01',
	uttaksgradFom: '2025-05-01',
	sivilstatus: 'UGIFT',
	harGjenlevenderett: false,
	harUtenlandsopphold: false,
}

test.describe('Livsvarig AFP i brev', () => {
	for (const beloep of [0, 8347]) {
		test(`viser AFP-tekst ved 20 prosent AP og AFP-beløp ${beloep}`, async ({
			page,
		}) => {
			await setupDefaultMocks(page)
			await mockApi(page, API_URLS.LIVSVARIG_AFP_STATUS, undefined, {
				harLivsvarigOffentligAfp: true,
			})
			await mockApi(page, API_URLS.VEDTAK, MOCK_FILES.VEDTAK_UTEN_VEDTAK, {
				harVedtak: true,
				loependeAlderspensjon: {
					...loependeAlderspensjon,
					livsvarigOffentligAfpMaanedsbeloep: beloep,
				},
			})
			await page.goto('/?pid=encrypted-default-pid')
			await expect(
				page.getByText(
					'Brukeren har livsvarig AFP i offentlig sektor. Beløpet vil inkluderes i vilkårsprøvingen av alderspensjon.',
					{ exact: true }
				)
			).toBeVisible()
			await expect(
				page.getByText('Skal AFP-beløp hentes i beregningen?', { exact: true })
			).toHaveCount(0)
		})
	}

	test('bruker AFP-beløp på 0 fra vedtak uten å hente fra TP', async ({
		page,
	}) => {
		await setupDefaultMocks(page)
		await mockApi(page, API_URLS.LIVSVARIG_AFP_STATUS, undefined, {
			harLivsvarigOffentligAfp: true,
		})
		await mockApi(page, API_URLS.VEDTAK, MOCK_FILES.VEDTAK_UTEN_VEDTAK, {
			harVedtak: true,
			loependeAlderspensjon: {
				...loependeAlderspensjon,
				livsvarigOffentligAfpMaanedsbeloep: 0,
			},
		})
		await mockApi(page, API_URLS.SIMULERING, MOCK_FILES.SIMULERING_V1)
		const tpRequests: string[] = []
		page.on('request', (request) => {
			if (request.url().includes('/v4/tpo-livsvarig-offentlig-afp')) {
				tpRequests.push(request.url())
			}
		})
		await page.goto('/?pid=encrypted-default-pid')
		await fillMainFormFields({
			page,
			withDefaults: false,
			fields: {
				'inntekt-foer-uttak': '500000',
				'alder-uttak-aar': '65',
				'alder-uttak-md': '0',
				uttaksgrad: '100',
				'har-inntekt-vsa-helt-uttak': 'Nei',
			},
		})
		await expect(
			page.getByText('Skal AFP-beløp hentes i beregningen?', { exact: true })
		).toHaveCount(0)
		const simuleringRequest = page.waitForRequest(API_URLS.SIMULERING)
		await page.getByTestId('beregn-button').click()
		const body: unknown = (await simuleringRequest).postDataJSON()
		expect(body).toEqual(
			expect.objectContaining({
				offentligAfp: {
					innvilgetLivsvarigAfpListe: [
						{ aarligBruttoBeloep: 0, uttakFom: '2025-05-01' },
					],
				},
			})
		)
		expect(tpRequests).toHaveLength(0)
	})

	for (const scenario of [
		{
			navn: 'ingen vedtak',
			harVedtakAP: false,
			harVedtakLivsvarigAFP: false,
			tpOrdningNavn: 'KLP',
			beskrivelse: estimertBeskrivelse,
		},
		{
			navn: 'kun AP-vedtak',
			harVedtakAP: true,
			harVedtakLivsvarigAFP: false,
			tpOrdningNavn: 'KLP',
			beskrivelse: estimertBeskrivelse,
		},
		{
			navn: 'kun AFP-vedtak',
			harVedtakAP: false,
			harVedtakLivsvarigAFP: true,
			tpOrdningNavn: 'KLP',
			beskrivelse: hentetBeskrivelse,
		},
		{
			navn: 'AFP-vedtak uten navn på tjenestepensjonsordningen',
			harVedtakAP: false,
			harVedtakLivsvarigAFP: true,
			tpOrdningNavn: undefined,
			beskrivelse: hentetBeskrivelse.replace(
				'KLP',
				'tjenestepensjonsordningen din'
			),
		},
		{
			navn: 'AP- og AFP-vedtak',
			harVedtakAP: true,
			harVedtakLivsvarigAFP: true,
			tpOrdningNavn: 'Statens pensjonskasse',
			beskrivelse: spkBeskrivelse,
		},
	]) {
		test(`sender riktig brevtekst og AFP-beløp ved uttaksalder ved ${scenario.navn}`, async ({
			page,
		}) => {
			await setupDefaultMocks(page)
			await page.route(
				'**/api/feature/internsimulator.lagre-brev-button',
				(route) => route.fulfill({ json: { enabled: true } })
			)
			await page.route('**/api/intern/v1/enheter', (route) =>
				route.fulfill({
					json: { enhetListe: [{ id: '1234', navn: 'Testenhet' }] },
				})
			)
			await mockApi(page, API_URLS.LIVSVARIG_AFP_STATUS, undefined, {
				harLivsvarigOffentligAfp: scenario.harVedtakLivsvarigAFP,
			})
			await mockApi(page, API_URLS.LIVSVARIG_AFP_BELOEP, undefined, {
				afpStatus: 'INNVILGET',
				tpOrdningNavn: scenario.tpOrdningNavn,
				virkningFom: '2027-01-01',
				maanedligBeloepListe: [
					{ virkningFom: '2029-01-01', beloep: 8347 },
					{ virkningFom: '2030-01-01', beloep: 9000 },
				],
			})
			if (scenario.harVedtakAP) {
				await mockApi(page, API_URLS.VEDTAK, MOCK_FILES.VEDTAK_UTEN_VEDTAK, {
					harVedtak: true,
					fremtidigAlderspensjon: { grad: 100, fom: '2031-05-01' },
				})
			}
			const afpBeloepKilde = scenario.harVedtakLivsvarigAFP
				? 'TP_ORDNING'
				: 'NAV_ESTIMERT'
			await mockApi(page, API_URLS.SIMULERING, MOCK_FILES.SIMULERING_V1, {
				livsvarigOffentligAfpListe: [
					{ ...foersteUtbetaling, afpBeloepKilde },
					{
						alderAar: 67,
						maanedligBeloep: 8500,
						aarligBeloep: 102000,
						afpBeloepKilde,
					},
				],
				maanedligAlderspensjonForKnekkpunkter: {
					vedGradertUttak: { beloep: 10000, inntektspensjonBeloep: 10000 },
					vedHeltUttak: { beloep: 23333, inntektspensjonBeloep: 23333 },
				},
			})
			const lagreUrl = '**/api/intern/v1/lagre-simulering'
			await page.route(lagreUrl, (route) =>
				route.fulfill({ json: { url: 'about:blank' } })
			)
			await page.goto(
				'/?pid=encrypted-default-pid&saksbehandlerValgtEnhet=1234'
			)
			await fillMainFormFields({
				page,
				withDefaults: false,
				fields: {
					afp: scenario.harVedtakLivsvarigAFP ? 'Ja' : 'Ja, offentlig',
					'eps-har-pensjon': 'Nei',
					'eps-har-inntekt-over-2g': 'Ja',
					'har-opphold-utenfor-norge': 'Nei',
					'inntekt-foer-uttak': '500000',
					'alder-uttak-aar': '65',
					'alder-uttak-md': '0',
					uttaksgrad: '50',
				},
			})
			await page.getByTestId('inntekt-vsa-gradert-uttak').fill('0')
			await page.getByTestId('alder-helt-uttak-aar').selectOption('67')
			await page.getByTestId('alder-helt-uttak-md').selectOption('0')
			await page
				.getByTestId('har-inntekt-vsa-helt-uttak')
				.getByLabel('Nei')
				.check()
			const simuleringRequest = page.waitForRequest(API_URLS.SIMULERING)
			await page.getByTestId('beregn-button').click()
			const body: unknown = (await simuleringRequest).postDataJSON()
			if (scenario.harVedtakLivsvarigAFP) {
				expect(body).toEqual(
					expect.objectContaining({
						offentligAfp: {
							innvilgetLivsvarigAfpListe: [
								{
									aarligBruttoBeloep: 100164,
									uttakFom: '2027-01-01',
								},
							],
						},
					})
				)
			}
			await expect(
				page
					.getByTestId('beregning-section-gradert')
					.getByRole('row', { name: /Livsvarig AFP/ })
			).toContainText('8 347')
			const aarsoversikt = page.getByRole('table', {
				name: 'Årlig inntekt og pensjon',
			})
			await expect(aarsoversikt).toBeVisible()
			await expect(
				aarsoversikt.getByRole('columnheader', { name: 'Avtalefestet pensjon' })
			).toHaveCount(0)
			if (scenario.harVedtakLivsvarigAFP) {
				await expect(
					page
						.getByTestId('beregning-section-gradert')
						.getByText(
							`AFP-beløpet er hentet fra ${scenario.tpOrdningNavn ?? 'tjenestepensjonsordningen din'}.`,
							{ exact: true }
						)
				).toBeVisible()
			}

			const request = page.waitForRequest(lagreUrl)
			await page
				.getByRole('button', { name: 'Opprett brev', exact: true })
				.click()
			const payload: unknown = (await request).postDataJSON()
			expect(payload).toEqual(
				expect.objectContaining({
					navEnhetId: '1234',
					simuleringsinformasjon: expect.objectContaining({
						visAfpIAarsoversikt: false,
						forbeholdVisningsvilkaar: ['BEREGNER_AFP_GENERELT'],
						gradertUttakInformasjon: {
							alder: { aar: 65, maaneder: 0 },
							uttaksdato: '01.05.2029',
							grad: 50,
						},
						heltUttakInformasjon: {
							alder: { aar: 67, maaneder: 0 },
							uttaksdato: '01.05.2031',
							grad: 100,
						},
					}),
					maanedligAlderspensjonForKnekkpunkter: expect.objectContaining({
						vedGradertUttak: expect.objectContaining({ beloep: 10000 }),
						vedHeltUttak: expect.objectContaining({ beloep: 23333 }),
					}),
					afpOffentligLivsvarig: {
						beskrivelse: scenario.beskrivelse,
						beloep: foersteUtbetaling,
					},
					afpOffentligTidsbegrenset: null,
				})
			)
		})
	}
})
