import type { SimuleringRequestBody } from '@pensjonskalkulator-frontend-monorepo/types'
import { type Page, expect, test } from '@playwright/test'

import { loadJSONMock, mockApi } from '../utils/mock'
import {
	API_URLS,
	MOCK_FILES,
	fillMainFormFields,
	navigateToApp,
	setupDefaultMocks,
} from '../utils/test-helpers'

const PERSON_FOEDT_FOER_1963 = {
	foedselsdato: '1960-04-30',
}

async function setupSimuleringMockWithCapture(
	page: Page,
	overrides: Record<string, unknown>
) {
	let capturedBody: SimuleringRequestBody | undefined
	const baseMock = (await loadJSONMock('simulering-v1.json')) as Record<
		string,
		unknown
	>

	const body = JSON.stringify({
		...baseMock,
		...overrides,
	})

	await page.route(API_URLS.SIMULERING, (route) => {
		capturedBody = route.request().postDataJSON() as SimuleringRequestBody
		return route.fulfill({
			status: 200,
			contentType: 'application/json',
			body,
		})
	})

	return {
		getCapturedBody: () => capturedBody,
	}
}

async function setupSimuleringMockWithAfpOffentlig(page: Page) {
	return setupSimuleringMockWithCapture(page, {
		tidsbegrensetOffentligAfp: {
			alderAar: 65,
			totaltAfpBeloep: 183420,
			tidligereArbeidsinntekt: 550000,
			grunnbeloep: 124028,
			sluttpoengtall: 4.12,
			trygdetid: 40,
			poengaarTom1991: 12,
			poengaarFom1992: 28,
			grunnpensjon: 6600,
			tilleggspensjon: 5200,
			afpTillegg: 3100,
			saertillegg: 385,
			afpGrad: 100,
			erAvkortet: false,
		},
	})
}

async function setupSimuleringMockWithServiceberegning(page: Page) {
	return setupSimuleringMockWithCapture(page, {
		serviceberegnetAfp: {
			beregnetAfp: {
				totalbelopAfp: 185820,
				virkFom: '2026-01-01',
				tidligereArbeidsinntekt: 550000,
				grunnbelop: 124028,
				sluttpoengtall: 4.12,
				trygdetid: 40,
				poengar: 40,
				poeangarF92: 28,
				poeangarE91: 12,
				grunnpensjon: 6600,
				tilleggspensjon: 5200,
				afpTillegg: 3100,
				saertillegg: 585,
				afpGrad: 100,
				erAvkortet: false,
			},
		},
	})
}

async function selectFirstAvailableUttaksalder(page: Page) {
	const alderAar = page.getByTestId('alder-uttak-aar')
	const alderMd = page.getByTestId('alder-uttak-md')

	const firstAvailableAar = await alderAar.evaluate((element) => {
		const select = element as HTMLSelectElement
		return Array.from(select.options)
			.map((option) => option.value)
			.find((value) => value !== '')
	})

	if (!firstAvailableAar) {
		throw new Error('Fant ingen tilgjengelig alder (år) for uttak.')
	}

	await alderAar.selectOption(firstAvailableAar)

	const firstAvailableMd = await alderMd.evaluate((element) => {
		const select = element as HTMLSelectElement
		return Array.from(select.options)
			.map((option) => option.value)
			.find((value) => value !== '')
	})

	if (!firstAvailableMd) {
		throw new Error('Fant ingen tilgjengelig alder (måned) for uttak.')
	}

	await alderMd.selectOption(firstAvailableMd)
}

async function fillFormWithAfpOffentlig(page: Page) {
	await page.getByTestId('eps-har-pensjon').getByLabel('Nei').check()
	await page.getByTestId('eps-har-inntekt-over-2g').getByLabel('Ja').check()
	await page.getByTestId('har-opphold-utenfor-norge').getByLabel('Nei').check()
	await page.getByTestId('afp').getByLabel('Ja, offentlig').check()
	await page.getByTestId('inntekt-foer-uttak').fill('500000')
	await selectFirstAvailableUttaksalder(page)
	await page.getByTestId('inntekt-siste-maaned-foer-uttak').fill('45000')
	await page.getByTestId('aarsinntekt-samtidig-med-afp').fill('120000')
}

async function fillFormWithServiceberegning(page: Page) {
	await page.getByTestId('eps-har-pensjon').getByLabel('Nei').check()
	await page.getByTestId('eps-har-inntekt-over-2g').getByLabel('Ja').check()
	await page.getByTestId('har-opphold-utenfor-norge').getByLabel('Nei').check()
	await page
		.getByTestId('afp')
		.getByLabel('Serviceberegning AFP for saksbehandler')
		.check()
	await selectFirstAvailableUttaksalder(page)
	await page.getByTestId('inntekt-siste-maaned-foer-uttak').fill('45000')
	await page.getByTestId('aarsinntekt-samtidig-med-afp').fill('120000')
}

test.describe('AFP Offentlig', () => {
	test('viser ikke vilkårsvarsel for gammel AFP ved livsvarig AFP', async ({
		page,
	}) => {
		await setupDefaultMocks(page, { foedselsdato: '1963-04-30' })
		const alertId = 'afp.vilkaarsproeving.vilkaar-ikke-oppfylt'
		await page.route(API_URLS.SANITY, (route) =>
			route.fulfill({
				json: {
					result: [
						{
							name: alertId,
							type: 'local-alert',
							status: 'warning',
							overskrift:
								'Et eller flere av følgende vilkårene for uttak av AFP er ikke oppfylt',
							innhold: [],
						},
					],
				},
			})
		)
		await setupSimuleringMockWithCapture(page, {
			vilkaarsproevingsresultat: {
				erInnvilget: false,
				alternativ: { heltUttakAlder: { aar: 67, maaneder: 0 } },
			},
		})
		await navigateToApp(page)
		await page.getByTestId('eps-har-pensjon').getByLabel('Nei').check()
		await page.getByTestId('eps-har-inntekt-over-2g').getByLabel('Ja').check()
		await fillMainFormFields({
			page,
			fields: {
				afp: 'Ja, offentlig',
				'alder-uttak-aar': '65',
				'alder-uttak-md': '0',
			},
		})
		await page.getByTestId('beregn-button').click()
		await expect(page.getByTestId('vilkaarsproeving-alert')).toHaveCount(1)
		await expect(page.getByTestId(alertId)).toHaveCount(0)
	})

	test('viser kun ett uføretrygd-varsel ved livsvarig offentlig AFP', async ({
		page,
	}) => {
		const afpAlert = 'beregning.ufoeretrygd-med-sim-ap-og-afp-privat'
		const folketrygdAlert =
			'beregning.ufoeretrygd-med-sim-ap-og-afp-offentlig-eller-service-beregning'
		const livsvarigAlertId = 'beregning.livsvarig-AFP-forvaltes-ikke'

		await setupDefaultMocks(page)
		await mockApi(page, API_URLS.SANITY, undefined, {
			result: [livsvarigAlertId, afpAlert].map((name) => ({
				name,
				type: 'local-alert',
				status: 'info',
				overskrift: name,
				innhold: [],
			})),
		})
		await mockApi(page, API_URLS.VEDTAK, MOCK_FILES.VEDTAK_UTEN_VEDTAK, {
			harVedtak: true,
			ufoeretrygdgrad: 100,
		})
		await mockApi(page, API_URLS.LIVSVARIG_AFP_STATUS, undefined, {
			harLivsvarigOffentligAfp: false,
		})
		await navigateToApp(page)
		await page.getByTestId('afp').getByLabel('Ja, offentlig').check()

		await expect(page.getByTestId(afpAlert)).toBeVisible()
		await expect(page.getByTestId(folketrygdAlert)).toHaveCount(0)
		const livsvarigAlert = page.getByTestId(livsvarigAlertId)
		await expect(livsvarigAlert).toBeVisible()
		const livsvarigBoks = await livsvarigAlert.boundingBox()
		const ufoereBoks = await page.getByTestId(afpAlert).boundingBox()
		expect(ufoereBoks!.y - (livsvarigBoks!.y + livsvarigBoks!.height)).toBe(16)

		await page.getByTestId('afp').getByLabel('Nei').check()
		await expect(page.getByTestId(afpAlert)).toHaveCount(0)
	})

	test.describe('Livsvarig AFP', () => {
		for (const [afp, ufoeretrygdgrad, antallAvsnitt] of [
			['Ja, offentlig', 100, 1],
			['Ja, privat', 100, 1],
			['Nei', 100, 0],
			['Ja, offentlig', 0, 0],
		] as const) {
			test(`uføretrygdforbehold ved AFP-valget «${afp}» og ${ufoeretrygdgrad} % uføretrygd`, async ({
				page,
			}) => {
				await setupDefaultMocks(page, { foedselsdato: '1963-04-30' })
				await mockApi(page, API_URLS.VEDTAK, MOCK_FILES.VEDTAK_UTEN_VEDTAK, {
					harVedtak: ufoeretrygdgrad > 0,
					ufoeretrygdgrad,
				})
				await mockApi(
					page,
					'**/api/feature/forbehold-intern-synlig',
					undefined,
					{
						enabled: true,
					}
				)
				const forbehold = (await loadJSONMock(
					'sanity-forbehold-avsnitt-data.json'
				)) as {
					result: Array<{ visIntern: boolean; innholdIntern: unknown }>
				}
				await page.route(
					(url) =>
						url.searchParams
							.get('query')
							?.includes('_type == "forbeholdAvsnitt"') === true,
					(route) =>
						route.fulfill({
							json: {
								result: forbehold.result
									.filter((avsnitt) => avsnitt.visIntern)
									.map((avsnitt) => ({
										...avsnitt,
										innhold: avsnitt.innholdIntern,
									})),
							},
						})
				)
				await mockApi(page, API_URLS.SIMULERING, MOCK_FILES.SIMULERING_V1, {
					livsvarigOffentligAfpListe:
						afp === 'Ja, offentlig'
							? [{ alderAar: 67, maanedligBeloep: 8347, aarligBeloep: 100164 }]
							: [],
				})
				await navigateToApp(page)
				await page.getByTestId('eps-har-pensjon').getByLabel('Nei').check()
				await page
					.getByTestId('eps-har-inntekt-over-2g')
					.getByLabel('Ja')
					.check()
				await fillMainFormFields({ page, fields: { afp } })
				await page.getByTestId('beregn-button').click()
				await page.getByRole('tab', { name: 'Forbehold' }).click()

				const panel = page.getByRole('tabpanel', { name: 'Forbehold' })
				await expect(
					panel.getByRole('heading', { name: 'Uføretrygd og AFP', exact: true })
				).toHaveCount(antallAvsnitt)
				await expect(
					panel.getByText(
						'I beregningen av AFP forutsetter vi at du sier fra deg uføretrygden før du fyller 62 år.',
						{ exact: true }
					)
				).toHaveCount(antallAvsnitt)
			})
		}

		for (const harLivsvarigOffentligAfp of [true, false]) {
			test(`viser AFP-felt ved harLivsvarigOffentligAfp ${harLivsvarigOffentligAfp}`, async ({
				page,
			}) => {
				await setupDefaultMocks(page)
				await mockApi(page, API_URLS.LIVSVARIG_AFP_STATUS, undefined, {
					harLivsvarigOffentligAfp,
				})
				await page.route(API_URLS.SANITY, (route) =>
					route.fulfill({
						status: 200,
						json: {
							result: [
								{
									name: 'beregning.livsvarig-AFP-forvaltes-ikke',
									type: 'local-alert',
									status: 'info',
									overskrift:
										'Merk at livsvarig AFP ikke forvaltes av Nav og bare skal velges hvis det er relevant for veiledningen.',
									innhold: [],
								},
							],
						},
					})
				)
				const response = page.waitForResponse((apiResponse) =>
					apiResponse.url().includes('/v1/har-livsvarig-offentlig-afp')
				)

				await navigateToApp(page)
				await response
				await expect(
					page.getByText(
						'Brukeren har livsvarig AFP i offentlig sektor fra tjenestepensjonsordning.',
						{ exact: true }
					)
				).toHaveCount(harLivsvarigOffentligAfp ? 1 : 0)
				await expect(
					page.getByText(
						'Brukeren har livsvarig AFP i offentlig sektor. Beløpet vil inkluderes i vilkårsprøvingen av alderspensjon.',
						{ exact: true }
					)
				).toHaveCount(0)
				await expect(
					page.getByRole('heading', { name: 'AFP', exact: true })
				).toHaveCount(harLivsvarigOffentligAfp ? 1 : 0)
				await expect(page.getByTestId('afp')).toHaveCount(1)
				await expect(
					page.getByRole('radiogroup', {
						name: 'Skal AFP-beløp hentes i beregningen?',
					})
				).toHaveCount(harLivsvarigOffentligAfp ? 1 : 0)
				const alert = page.getByTestId('beregning.livsvarig-AFP-forvaltes-ikke')
				await expect(alert).toHaveCount(0)

				if (harLivsvarigOffentligAfp) {
					const heading = page.getByRole('heading', {
						name: 'AFP',
						exact: true,
					})
					await expect(heading).toBeVisible()
					expect(
						await heading.evaluate(
							(element) =>
								element.nextElementSibling!.getBoundingClientRect().top -
								element.getBoundingClientRect().bottom
						)
					).toBe(8)
					await expect
						.poll(() =>
							page
								.getByTestId('afp')
								.evaluate(
									(element) =>
										element.getBoundingClientRect().top -
										element.parentElement!.previousElementSibling!.getBoundingClientRect()
											.bottom
								)
						)
						.toBe(24)
					await page
						.getByTestId('afp')
						.getByRole('radio', { name: 'Ja', exact: true })
						.check()
					await expect(alert).toBeVisible()
					await expect
						.poll(() =>
							alert.evaluate(
								(element) =>
									element.getBoundingClientRect().top -
									element.parentElement!.previousElementSibling!.getBoundingClientRect()
										.bottom
							)
						)
						.toBe(8)
					for (const valg of ['Ja', 'Nei']) {
						await page
							.getByTestId('afp')
							.getByRole('radio', { name: valg, exact: true })
							.check()
						await expect(alert).toHaveCount(valg === 'Ja' ? 1 : 0)
					}
				} else {
					await page.getByTestId('beregn-button').click()
					await expect(
						page.getByTestId('afp').getByText('Velg om AFP skal inkluderes.')
					).toBeVisible()
					for (const valg of ['Ja, offentlig', 'Ja, privat', 'Nei']) {
						await page.getByTestId('afp').getByLabel(valg).check()
						await expect(alert).toHaveCount(valg === 'Ja, offentlig' ? 1 : 0)
						if (valg === 'Ja, offentlig') {
							await expect
								.poll(() =>
									alert.evaluate(
										(element) =>
											element.getBoundingClientRect().top -
											element.parentElement!.previousElementSibling!.getBoundingClientRect()
												.bottom
									)
								)
								.toBe(8)
						}
					}
				}
			})
		}

		for (const beloep of [null, 0, 8347]) {
			test(`viser AFP-tekst ved AP-vedtak og AFP-beløp ${beloep}`, async ({
				page,
			}) => {
				await setupDefaultMocks(page)
				await mockApi(page, API_URLS.VEDTAK, MOCK_FILES.VEDTAK, {
					loependeAlderspensjon: {
						livsvarigOffentligAfpMaanedsbeloep: beloep,
					},
				})
				await mockApi(page, API_URLS.LIVSVARIG_AFP_STATUS, undefined, {
					harLivsvarigOffentligAfp: true,
				})

				await navigateToApp(page)

				await expect(
					page.getByText(
						'Brukeren har livsvarig AFP i offentlig sektor. Beløpet vil inkluderes i vilkårsprøvingen av alderspensjon.',
						{ exact: true }
					)
				).toHaveCount(beloep === null ? 0 : 1)
				await expect(
					page.getByText(
						'Brukeren har livsvarig AFP i offentlig sektor fra tjenestepensjonsordning.',
						{ exact: true }
					)
				).toHaveCount(beloep === null ? 1 : 0)
			})
		}

		for (const { maanedligBeloep, forventetBeloep } of [
			{ maanedligBeloep: 8347, forventetBeloep: '8 347' },
			{ maanedligBeloep: 0, forventetBeloep: '0' },
		]) {
			test(`henter AFP med beløp ${maanedligBeloep} etter ja, også etter nullstilling`, async ({
				page,
			}) => {
				await setupDefaultMocks(page)
				await mockApi(page, API_URLS.LIVSVARIG_AFP_STATUS, undefined, {
					harLivsvarigOffentligAfp: true,
				})
				await mockApi(page, API_URLS.LIVSVARIG_AFP_BELOEP, undefined, {
					afpStatus: 'INNVILGET',
					virkningFom: '2027-01-01',
					maanedligBeloepListe: [
						{ virkningFom: '2027-01-01', beloep: maanedligBeloep },
					],
				})
				await setupSimuleringMockWithCapture(page, {
					livsvarigOffentligAfpListe: [
						{
							alderAar: 65,
							maanedligBeloep,
							aarligBeloep: maanedligBeloep * 12,
						},
					],
					maanedligAlderspensjonForKnekkpunkter: {
						vedHeltUttak: { beloep: 23333, inntektspensjonBeloep: 23333 },
					},
				})
				await navigateToApp(page)
				await expect(
					page.getByRole('heading', { name: 'AFP', exact: true })
				).toBeVisible()

				for (const nullstill of [false, true]) {
					if (nullstill) {
						await page.getByTestId('nullstill-button').click()
					}
					await fillMainFormFields({
						page,
						withDefaults: false,
						fields: {
							afp: 'Ja',
							'eps-har-pensjon': 'Nei',
							'eps-har-inntekt-over-2g': 'Ja',
							'har-opphold-utenfor-norge': 'Nei',
							'inntekt-foer-uttak': '500000',
							'alder-uttak-aar': '65',
							'alder-uttak-md': '0',
							uttaksgrad: '100',
							'har-inntekt-vsa-helt-uttak': 'Nei',
						},
					})
					await expect(page.getByTestId('afp')).toHaveCount(1)
					const request = page.waitForRequest(API_URLS.SIMULERING)
					await page.getByTestId('beregn-button').click()
					expect((await request).postDataJSON()).toMatchObject({
						simuleringstype: 'ALDERSPENSJON_MED_LIVSVARIG_OFFENTLIG_AFP',
					})
					await expect(
						page
							.getByTestId('beregning-section-helt')
							.getByRole('row', { name: /Livsvarig AFP/ })
							.getByRole('cell', { name: forventetBeloep, exact: true })
					).toBeVisible()
				}
			})
		}

		test('krever et valg og lar ja/nei styre om AFP-beløpet skal hentes', async ({
			page,
		}) => {
			await setupDefaultMocks(page)
			const alertId = 'beregning.livsvarig-AFP-forvaltes-ikke'
			await mockApi(page, API_URLS.SANITY, undefined, {
				result: [
					{
						name: alertId,
						type: 'local-alert',
						status: 'info',
						overskrift: 'Merk at livsvarig AFP ikke forvaltes av Nav',
						innhold: [],
					},
				],
			})
			let antallBeloepKall = 0
			await page.route(API_URLS.LIVSVARIG_AFP_BELOEP, (route) => {
				antallBeloepKall++
				return route.fulfill({
					json: {
						afpStatus: 'INNVILGET',
						virkningFom: '2027-01-01',
						sistBenyttetGrunnbeloep: 130160,
						maanedligBeloepListe: [
							{ virkningFom: '2031-01-01', beloep: 9000 },
							{ virkningFom: '2029-01-01', beloep: 8347 },
						],
					},
				})
			})
			await mockApi(page, API_URLS.LIVSVARIG_AFP_STATUS, undefined, {
				harLivsvarigOffentligAfp: true,
			})
			const capture = await setupSimuleringMockWithCapture(page, {
				livsvarigOffentligAfpListe: [
					{ alderAar: 65, maanedligBeloep: 8347, aarligBeloep: 100164 },
				],
			})
			await navigateToApp(page)
			const sporsmaal = page.getByRole('radiogroup', {
				name: 'Skal AFP-beløp hentes i beregningen?',
			})
			await expect(sporsmaal).toBeVisible()
			await expect(page.getByTestId(alertId)).toHaveCount(0)
			expect(antallBeloepKall).toBe(0)
			await page.getByTestId('beregn-button').click()
			await expect(
				sporsmaal.getByText('Velg om AFP-beløp skal hentes i beregningen.')
			).toBeVisible()
			expect(capture.getCapturedBody()).toBeUndefined()

			await page.getByTestId('eps-har-pensjon').getByLabel('Nei').check()
			await page.getByTestId('eps-har-inntekt-over-2g').getByLabel('Ja').check()
			await fillMainFormFields({
				page,
				fields: {
					'alder-uttak-aar': '65',
					'alder-uttak-md': '0',
				},
			})
			await sporsmaal.getByRole('radio', { name: 'Ja', exact: true }).check()
			await expect(page.getByTestId(alertId)).toBeVisible()
			expect(antallBeloepKall).toBe(0)
			await page.getByTestId('beregn-button').click()
			await expect
				.poll(() => capture.getCapturedBody()?.simuleringstype)
				.toBe('ALDERSPENSJON_MED_LIVSVARIG_OFFENTLIG_AFP')
			expect(antallBeloepKall).toBe(1)
			expect(
				capture.getCapturedBody()?.offentligAfp?.innvilgetLivsvarigAfpListe
			).toEqual([
				{
					aarligBruttoBeloep: 100164,
					uttakFom: '2027-01-01',
					sistRegulertGrunnbeloep: 130160,
				},
			])
			await expect(
				page
					.getByTestId('beregning-section-helt')
					.getByRole('row', { name: /Livsvarig AFP/ })
			).toContainText('8 347')
			await expect(page.getByTestId(alertId)).toBeVisible()

			const nySimulering = page.waitForRequest(API_URLS.SIMULERING)
			await page.getByTestId('beregn-button').click()
			await nySimulering
			expect(antallBeloepKall).toBe(2)

			await sporsmaal.getByRole('radio', { name: 'Nei', exact: true }).check()
			await expect(page.getByTestId(alertId)).toHaveCount(0)
			await page.getByTestId('beregn-button').click()
			await expect
				.poll(() => capture.getCapturedBody()?.simuleringstype)
				.toBe('ALDERSPENSJON')
			expect(capture.getCapturedBody()?.offentligAfp).toBeUndefined()
			expect(antallBeloepKall).toBe(2)
			await expect(
				page.getByRole('row', { name: /Livsvarig AFP/ })
			).toHaveCount(0)
		})

		const manglendeBeloepVarsel = 'afp.klarte-ikke-hente-beløp-livsvarig'
		for (const { navn, svar, varselId, simuleringstype } of [
			{
				navn: '503 fra AFP-oppslaget',
				svar: { status: 503, json: { message: 'Utilgjengelig' } },
				simuleringstype: 'ALDERSPENSJON_MED_LIVSVARIG_OFFENTLIG_AFP',
				varselId: 'afp.klarte-ikke-sjekke-livsvarig',
			},
			{
				navn: '500 fra AFP-oppslaget',
				svar: { status: 500, json: { message: 'Utilgjengelig' } },
				simuleringstype: 'ALDERSPENSJON',
				varselId: manglendeBeloepVarsel,
			},
			{
				navn: 'blokkert AFP-oppslag',
				svar: null,
				simuleringstype: 'ALDERSPENSJON',
				varselId: manglendeBeloepVarsel,
			},
			{
				navn: 'innvilget AFP uten beløp',
				svar: { json: { afpStatus: 'INNVILGET', maanedligBeloepListe: [] } },
				simuleringstype: 'ALDERSPENSJON',
				varselId: manglendeBeloepVarsel,
			},
		]) {
			test(`viser varsel ved ${navn} og henter beløp ved ny beregning`, async ({
				page,
			}) => {
				await setupDefaultMocks(page)
				await mockApi(page, API_URLS.LIVSVARIG_AFP_STATUS, undefined, {
					harLivsvarigOffentligAfp: true,
				})
				await page.route(API_URLS.LIVSVARIG_AFP_BELOEP, (route) =>
					svar ? route.fulfill(svar) : route.abort('blockedbyclient')
				)
				const capture = await setupSimuleringMockWithCapture(page, {})
				await navigateToApp(page)
				await page.getByTestId('eps-har-pensjon').getByLabel('Nei').check()
				await page
					.getByTestId('eps-har-inntekt-over-2g')
					.getByLabel('Ja')
					.check()
				await fillMainFormFields({
					page,
					fields: {
						afp: 'Ja',
						'alder-uttak-aar': '65',
						'alder-uttak-md': '0',
					},
				})
				await page.getByTestId('beregn-button').click()
				const warning = page.getByTestId(varselId)
				await expect(warning).toBeVisible()
				expect(capture.getCapturedBody()?.simuleringstype).toBe(simuleringstype)
				if (simuleringstype === 'ALDERSPENSJON') {
					expect(capture.getCapturedBody()?.offentligAfp).toBeUndefined()
				}
				await expect(page.getByTestId('simulering-feil')).toHaveCount(0)

				await mockApi(page, API_URLS.LIVSVARIG_AFP_BELOEP, undefined, {
					afpStatus: 'INNVILGET',
					maanedligBeloepListe: [{ virkningFom: '2026-11-24', beloep: 0 }],
				})
				await page.getByTestId('beregn-button').click()
				await expect
					.poll(
						() =>
							capture.getCapturedBody()?.offentligAfp
								?.innvilgetLivsvarigAfpListe
					)
					.toEqual([
						{
							aarligBruttoBeloep: 0,
							uttakFom: '2026-11-24',
						},
					])
				await expect(page.getByTestId('simulering-feil')).toHaveCount(0)
				await expect(warning).toHaveCount(0)
			})
		}

		test('estimerer AFP med varselikon når AFP ikke er innvilget', async ({
			page,
		}) => {
			await setupDefaultMocks(page)
			await mockApi(page, API_URLS.LIVSVARIG_AFP_STATUS, undefined, {
				harLivsvarigOffentligAfp: true,
			})
			await mockApi(page, API_URLS.LIVSVARIG_AFP_BELOEP, undefined, {
				afpStatus: 'SOEKT',
			})
			const capture = await setupSimuleringMockWithCapture(page, {
				livsvarigOffentligAfpListe: [
					{
						alderAar: 65,
						maanedligBeloep: 8347,
						aarligBeloep: 100164,
						afpBeloepKilde: 'NAV_ESTIMERT',
					},
				],
				maanedligAlderspensjonForKnekkpunkter: {
					vedHeltUttak: { beloep: 23333, inntektspensjonBeloep: 23333 },
				},
			})
			await navigateToApp(page)
			await page.getByTestId('eps-har-pensjon').getByLabel('Nei').check()
			await page.getByTestId('eps-har-inntekt-over-2g').getByLabel('Ja').check()
			await fillMainFormFields({
				page,
				fields: {
					afp: 'Ja',
					'alder-uttak-aar': '65',
					'alder-uttak-md': '0',
				},
			})
			await page.getByTestId('beregn-button').click()

			await expect
				.poll(() => capture.getCapturedBody()?.simuleringstype)
				.toBe('ALDERSPENSJON_MED_LIVSVARIG_OFFENTLIG_AFP')
			expect(capture.getCapturedBody()?.offentligAfp).toBeUndefined()
			const warning = page
				.getByTestId('beregning-section-helt')
				.getByTestId('beregning.afp-fremtidig-eller-sokt')
			await expect(warning).toBeVisible()
			await expect(page.getByTestId('simulering-feil')).toHaveCount(0)
			await expect(page.getByTestId(manglendeBeloepVarsel)).toHaveCount(0)
		})

		test('velger AFP-beløp etter alder ved gradert og helt uttak', async ({
			page,
		}) => {
			await setupDefaultMocks(page)
			const capture = await setupSimuleringMockWithCapture(page, {
				livsvarigOffentligAfpListe: [
					{ alderAar: 62, maanedligBeloep: 8000, aarligBeloep: 96000 },
					{ alderAar: 65, maanedligBeloep: 8347, aarligBeloep: 100164 },
					{ alderAar: 67, maanedligBeloep: 8500, aarligBeloep: 102000 },
				],
				maanedligAlderspensjonForKnekkpunkter: {
					vedGradertUttak: { beloep: 10000, inntektspensjonBeloep: 10000 },
					vedHeltUttak: { beloep: 23333, inntektspensjonBeloep: 23333 },
				},
			})
			await navigateToApp(page)
			await page.getByTestId('eps-har-pensjon').getByLabel('Nei').check()
			await page.getByTestId('eps-har-inntekt-over-2g').getByLabel('Ja').check()
			await fillMainFormFields({
				page,
				fields: {
					afp: 'Ja, offentlig',
					'alder-uttak-aar': '65',
					'alder-uttak-md': '0',
					uttaksgrad: '50',
				},
			})
			await page.getByTestId('inntekt-vsa-gradert-uttak').fill('0')
			await page.getByTestId('alder-helt-uttak-aar').selectOption('67')
			await page.getByTestId('alder-helt-uttak-md').selectOption('0')
			await page.getByTestId('beregn-button').click()

			await expect
				.poll(() => capture.getCapturedBody()?.simuleringstype)
				.toBe('ALDERSPENSJON_MED_LIVSVARIG_OFFENTLIG_AFP')
			const gradert = page.getByTestId('beregning-section-gradert')
			const helt = page.getByTestId('beregning-section-helt')
			await expect(
				gradert.getByRole('columnheader', {
					name: '50 % alderspensjon',
					exact: true,
				})
			).toBeVisible()
			await expect(
				helt.getByRole('columnheader', {
					name: '100 % alderspensjon',
					exact: true,
				})
			).toBeVisible()
			await expect(
				page.getByRole('columnheader', {
					name: 'AFP i offentlig sektor',
					exact: true,
				})
			).toHaveCount(2)
			await expect(
				gradert.getByRole('row', { name: /Livsvarig AFP/ })
			).toContainText('8 347')
			await expect(
				helt.getByRole('row', { name: /Livsvarig AFP/ })
			).toContainText('8 500')
			await expect(
				gradert.getByRole('row', { name: /Sum pensjon/ })
			).toContainText('18 347')
			await expect(
				helt.getByRole('row', { name: /Sum pensjon/ })
			).toContainText('31 833')
			await expect(
				page.getByTestId('beregning-section-offentlig-afp')
			).toHaveCount(0)
			await expect(
				helt.getByText(
					'AFP-beløpet er estimert av Nav og innebærer ikke en vurdering eller bekreftelse av rett til AFP.'
				)
			).toBeVisible()
			await expect(
				page.getByText('Opptjening AFP i offentlig sektor')
			).toHaveCount(0)

			await page.getByRole('checkbox', { name: 'Vis årsbeløp' }).check()
			await expect(
				helt.getByRole('row', { name: /Livsvarig AFP/ })
			).toContainText('102 000')
			await expect(
				gradert.getByRole('row', { name: /Sum pensjon/ })
			).toContainText('220 164')
			await expect(
				helt.getByRole('row', { name: /Sum pensjon/ })
			).toContainText('381 996')

			await page.getByTestId('afp').getByLabel('Nei').check()
			await page.getByTestId('beregn-button').click()
			await expect(
				page.getByRole('columnheader', {
					name: 'AFP i offentlig sektor',
					exact: true,
				})
			).toHaveCount(0)
			await expect(
				page.getByTestId('beregning-section-offentlig-afp')
			).toHaveCount(0)
		})

		test('bruker ikke AFP-beløp fra en annen alder ved gradert, helt og normert uttak', async ({
			page,
		}) => {
			await setupDefaultMocks(page)
			await setupSimuleringMockWithCapture(page, {
				livsvarigOffentligAfpListe: [
					{ alderAar: 62, maanedligBeloep: 8347, aarligBeloep: 100164 },
				],
				maanedligAlderspensjonForKnekkpunkter: {
					vedGradertUttak: { beloep: 10000, inntektspensjonBeloep: 10000 },
					vedHeltUttak: { beloep: 23333, inntektspensjonBeloep: 23333 },
					vedNormertPensjonsalder: {
						beloep: 15000,
						inntektspensjonBeloep: 15000,
					},
				},
			})
			await navigateToApp(page)
			await page.getByTestId('eps-har-pensjon').getByLabel('Nei').check()
			await page.getByTestId('eps-har-inntekt-over-2g').getByLabel('Ja').check()
			await fillMainFormFields({
				page,
				fields: {
					afp: 'Ja, offentlig',
					'alder-uttak-aar': '65',
					'alder-uttak-md': '0',
					uttaksgrad: '50',
				},
			})
			await page.getByTestId('inntekt-vsa-gradert-uttak').fill('0')
			await page.getByTestId('alder-helt-uttak-aar').selectOption('69')
			await page.getByTestId('alder-helt-uttak-md').selectOption('0')
			await page.getByTestId('beregn-button').click()

			for (const section of ['gradert', 'helt', 'gradert-67']) {
				await expect(
					page.getByTestId(`beregning-section-${section}`)
				).toBeVisible()
				await expect(
					page
						.getByTestId(`beregning-section-${section}`)
						.getByRole('row', { name: /Livsvarig AFP/ })
				).toHaveCount(0)
			}
		})

		for (const maanedligBeloep of [0, 8347]) {
			test(`viser livsvarig AFP ${maanedligBeloep} ved 0 % AP fra 65 år og helt uttak ved 67 år`, async ({
				page,
			}) => {
				await setupDefaultMocks(page)
				await mockApi(page, API_URLS.VEDTAK, MOCK_FILES.VEDTAK, {
					loependeAlderspensjon: {
						sivilstatus: 'UGIFT',
						harGjenlevenderett: false,
						harUtenlandsopphold: false,
					},
				})
				await setupSimuleringMockWithCapture(page, {
					livsvarigOffentligAfpListe: [
						{
							alderAar: 65,
							maanedligBeloep,
							aarligBeloep: maanedligBeloep * 12,
						},
						{ alderAar: 67, maanedligBeloep: 8500, aarligBeloep: 102000 },
					],
					maanedligAlderspensjonForKnekkpunkter: {
						vedHeltUttak: { beloep: 23333, inntektspensjonBeloep: 23333 },
					},
				})
				await navigateToApp(page)
				await fillMainFormFields({
					page,
					withDefaults: false,
					fields: {
						afp: 'Ja, offentlig',
						'inntekt-foer-uttak': '500000',
						'alder-uttak-aar': '65',
						'alder-uttak-md': '0',
						uttaksgrad: '0',
						'har-inntekt-vsa-helt-uttak': 'Nei',
					},
				})
				await page.getByTestId('inntekt-vsa-gradert-uttak').fill('0')
				await page.getByTestId('alder-helt-uttak-aar').selectOption('67')
				await page.getByTestId('alder-helt-uttak-md').selectOption('0')
				await page.getByTestId('beregn-button').click()

				const gradert = page.getByTestId('beregning-section-gradert')
				await expect(
					gradert.getByRole('heading', { name: /65 år/ })
				).toBeVisible()
				await expect(
					gradert.getByRole('row', { name: /Livsvarig AFP/ })
				).toContainText(maanedligBeloep === 0 ? '0' : '8 347')
				await expect(
					gradert.getByRole('columnheader', {
						name: '0 % alderspensjon',
						exact: true,
					})
				).toHaveCount(0)
				await expect(
					gradert.getByRole('row', { name: /Sum pensjon/ })
				).toHaveCount(0)
				await expect(
					page.getByTestId('beregning-section-offentlig-afp')
				).toHaveCount(0)
				await expect(
					page
						.getByTestId('beregning-section-helt')
						.getByRole('row', { name: /Livsvarig AFP/ })
				).toContainText('8 500')
				await page.getByRole('checkbox', { name: 'Vis årsbeløp' }).check()
				await expect(
					gradert.getByRole('row', { name: /Livsvarig AFP/ })
				).toContainText(maanedligBeloep === 0 ? '0' : '100 164')
			})
		}

		for (const scenario of [
			{ uttaksgrad: '100', alder: '65', normert: 'helt', apGrad: 100 },
			{ uttaksgrad: '50', alder: '66', normert: 'helt', apGrad: 100 },
			{ uttaksgrad: '50', alder: '69', normert: 'gradert', apGrad: 50 },
			{ uttaksgrad: '100', alder: '67', normert: null, apGrad: 100 },
			{ uttaksgrad: '100', alder: '69', normert: null, apGrad: 100 },
			{ uttaksgrad: '50', alder: '67', normert: null, apGrad: 100 },
		]) {
			test(`viser normert AFP-seksjon ${scenario.normert} ved ${scenario.uttaksgrad} % og helt uttak ${scenario.alder} år`, async ({
				page,
			}) => {
				await setupDefaultMocks(page)
				await setupSimuleringMockWithCapture(page, {
					livsvarigOffentligAfpListe: [
						{ alderAar: 62, maanedligBeloep: 8347, aarligBeloep: 100164 },
						{ alderAar: 65, maanedligBeloep: 8400, aarligBeloep: 100800 },
						{ alderAar: 66, maanedligBeloep: 8450, aarligBeloep: 101400 },
						{ alderAar: 67, maanedligBeloep: 8500, aarligBeloep: 102000 },
						{ alderAar: 69, maanedligBeloep: 8600, aarligBeloep: 103200 },
					],
					maanedligAlderspensjonForKnekkpunkter: {
						...(scenario.uttaksgrad === '50'
							? {
									vedGradertUttak: {
										beloep: 10000,
										inntektspensjonBeloep: 10000,
									},
								}
							: {}),
						vedHeltUttak: { beloep: 23333, inntektspensjonBeloep: 23333 },
						vedNormertPensjonsalder: {
							beloep: 15000,
							inntektspensjonBeloep: 15000,
						},
					},
				})
				await navigateToApp(page)
				await page.getByTestId('eps-har-pensjon').getByLabel('Nei').check()
				await page
					.getByTestId('eps-har-inntekt-over-2g')
					.getByLabel('Ja')
					.check()
				await fillMainFormFields({
					page,
					fields: {
						afp: 'Ja, offentlig',
						'alder-uttak-aar':
							scenario.uttaksgrad === '100' ? scenario.alder : '65',
						'alder-uttak-md': '0',
						uttaksgrad: scenario.uttaksgrad,
					},
				})
				if (scenario.uttaksgrad !== '100') {
					await page.getByTestId('inntekt-vsa-gradert-uttak').fill('0')
					await page
						.getByTestId('alder-helt-uttak-aar')
						.selectOption(scenario.alder)
					await page.getByTestId('alder-helt-uttak-md').selectOption('0')
				}
				await page.getByTestId('beregn-button').click()
				await expect(page.getByTestId('beregning-section-helt')).toBeVisible()
				for (const plassering of ['gradert', 'helt']) {
					const section = page.getByTestId(`beregning-section-${plassering}-67`)
					await expect(section).toHaveCount(
						scenario.normert === plassering ? 1 : 0
					)
					if (scenario.normert !== plassering) continue
					expect(
						await section.evaluate((element) =>
							element.previousElementSibling?.getAttribute('data-testid')
						)
					).toBe(`beregning-section-${plassering}`)
					await expect(
						section.getByRole('heading', { name: /67 år/ })
					).toBeVisible()
					await expect(
						section.getByRole('row', { name: /Livsvarig AFP/ })
					).toContainText('8 500')
					await expect(section.getByText('AFP i privat sektor')).toHaveCount(0)
					await expect(
						section.getByRole('columnheader', {
							name: `${scenario.apGrad} % alderspensjon`,
							exact: true,
						})
					).toBeVisible()
					await expect(
						section.getByRole('row', { name: /Sum pensjon/ })
					).toContainText('23 500')
					await page.getByRole('checkbox', { name: 'Vis årsbeløp' }).check()
					await expect(
						section.getByRole('row', { name: /Livsvarig AFP/ })
					).toContainText('102 000')
				}
			})
		}

		test('viser livsvarig AFP én gang når AP-utbetalinger mangler', async ({
			page,
		}) => {
			await setupDefaultMocks(page)
			await setupSimuleringMockWithCapture(page, {
				alderspensjonListe: [],
				maanedligAlderspensjonForKnekkpunkter: {},
				livsvarigOffentligAfpListe: [
					{ alderAar: 64, maanedligBeloep: 8347, aarligBeloep: 100164 },
					{ alderAar: 65, maanedligBeloep: 8500, aarligBeloep: 102000 },
				],
			})
			await navigateToApp(page)
			await page.getByTestId('eps-har-pensjon').getByLabel('Nei').check()
			await page.getByTestId('eps-har-inntekt-over-2g').getByLabel('Ja').check()
			await fillMainFormFields({
				page,
				fields: {
					afp: 'Ja, offentlig',
					'alder-uttak-aar': '65',
					'alder-uttak-md': '0',
				},
			})
			await page.getByTestId('beregn-button').click()

			const section = page.getByTestId('beregning-section-offentlig-afp')
			await expect(
				section.getByRole('heading', { name: 'AFP ved 65 år' })
			).toBeVisible()
			await expect(section.getByRole('row', { name: /Sum AFP/ })).toContainText(
				'8 500'
			)
			await expect(section.getByText('Alderspensjon og AFP')).toHaveCount(0)
			await expect(section.getByText('100 % alderspensjon')).toHaveCount(0)
			await expect(
				page.getByRole('row', { name: /Livsvarig AFP/ })
			).toHaveCount(1)
		})
	})

	test.describe('Ja, offentlig', () => {
		test.describe('Skjema', () => {
			test('viser offentlig AFP-felter når Ja, offentlig er valgt', async ({
				page,
			}) => {
				await setupDefaultMocks(page, PERSON_FOEDT_FOER_1963)
				await navigateToApp(page)

				await page.getByTestId('afp').getByLabel('Ja, offentlig').check()

				await expect(page.getByTestId('inntekt-foer-uttak')).toBeVisible()
				await expect(
					page.getByTestId('inntekt-siste-maaned-foer-uttak')
				).toBeVisible()
				await expect(
					page.getByTestId('aarsinntekt-samtidig-med-afp')
				).toBeVisible()
			})
		})

		test.describe('Beregning', () => {
			test('viser AFP-tabell i beregningsresultat for offentlig AFP', async ({
				page,
			}) => {
				await setupDefaultMocks(page, PERSON_FOEDT_FOER_1963)
				const capture = await setupSimuleringMockWithAfpOffentlig(page)
				await navigateToApp(page)

				await fillFormWithAfpOffentlig(page)
				await page.getByTestId('beregn-button').click()

				await expect.poll(() => capture.getCapturedBody()).toBeDefined()
				expect(capture.getCapturedBody()).toMatchObject({
					simuleringstype: 'ALDERSPENSJON_MED_TIDSBEGRENSET_OFFENTLIG_AFP',
					aarligInntektFoerUttakBeloep: 500000,
					gradertUttak: {
						grad: 100,
						aarligInntektVsaPensjonBeloep: 120000,
					},
					offentligAfp: {
						harInntektMaanedenFoerUttak: true,
						afpOrdning: 'STATLIG',
					},
				})

				await expect(page.getByTestId('beregning-section-helt')).toBeVisible()
			})
		})
	})

	test.describe('Serviceberegning AFP', () => {
		test.describe('Skjema', () => {
			test('viser serviceberegning-felter når serviceberegning er valgt', async ({
				page,
			}) => {
				await setupDefaultMocks(page, PERSON_FOEDT_FOER_1963)
				await navigateToApp(page)

				await page
					.getByTestId('afp')
					.getByLabel('Serviceberegning AFP for saksbehandler')
					.check()

				await expect(page.getByTestId('inntekt-foer-uttak')).not.toBeVisible()
				const uttaksaar = page.getByTestId('alder-uttak-aar')
				await expect(uttaksaar.locator('option').last()).toHaveText('66 år')
				await expect(
					page.getByRole('button', { name: 'Vis flere uttaksaldre' })
				).toHaveCount(0)
				await selectFirstAvailableUttaksalder(page)

				await expect(
					page.getByTestId('inntekt-siste-maaned-foer-uttak')
				).toBeVisible()
				await expect(
					page.getByTestId('aarsinntekt-samtidig-med-afp')
				).toBeVisible()

				await uttaksaar.selectOption('66')
				await expect(
					page.getByTestId('alder-uttak-md').locator('option').last()
				).toHaveAttribute('value', '11')
			})
		})

		test.describe('Beregning', () => {
			test('viser AFP-tabell i beregningsresultat for serviceberegning', async ({
				page,
			}) => {
				await setupDefaultMocks(page, PERSON_FOEDT_FOER_1963)
				const capture = await setupSimuleringMockWithServiceberegning(page)
				await navigateToApp(page)

				await fillFormWithServiceberegning(page)
				await page.getByTestId('beregn-button').click()

				await expect.poll(() => capture.getCapturedBody()).toBeDefined()
				expect(capture.getCapturedBody()).toMatchObject({
					simuleringstype: 'SERVICEBEREGN_AFP',
					gradertUttak: {
						grad: 100,
						aarligInntektVsaPensjonBeloep: 120000,
					},
					offentligAfp: {
						inntektMaanedFoerAfp: 45000,
						afpOrdning: 'STATLIG',
					},
				})

				await expect(
					page.getByTestId('beregning-section-helt-afp-serviceberegning')
				).toBeVisible()
			})
		})
	})
})
