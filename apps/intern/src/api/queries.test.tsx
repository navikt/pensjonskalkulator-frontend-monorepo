import type { SimuleringRequestBody } from '@pensjonskalkulator-frontend-monorepo/types'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'

import { useBeregningQuery, useLivsvarigAFPQuery } from './queries'

const request = {
	simuleringstype: 'ALDERSPENSJON_MED_LIVSVARIG_OFFENTLIG_AFP',
	heltUttak: { uttaksalder: { aar: 67, maaneder: 0 } },
	offentligAfp: { harInntektMaanedenFoerUttak: true },
} as SimuleringRequestBody

function renderBeregningQuery(
	simuleringRequest = request,
	skalHenteLivsvarigAfpBeloep = true
) {
	const client = new QueryClient({
		defaultOptions: { queries: { retry: false } },
	})
	return renderHook(
		() =>
			useBeregningQuery(
				'test-fnr',
				simuleringRequest,
				1,
				skalHenteLivsvarigAfpBeloep,
				'1964-01-01'
			),
		{
			wrapper: ({ children }: { children: ReactNode }) => (
				<QueryClientProvider client={client}>{children}</QueryClientProvider>
			),
		}
	)
}

describe('status for livsvarig AFP', () => {
	afterEach(() => vi.unstubAllGlobals())

	test('proever ikke feilet oppslag paa nytt naar skjemaet monteres', async () => {
		const fetchMock = vi
			.fn<typeof fetch>()
			.mockImplementation(() =>
				Promise.resolve(new Response(null, { status: 503 }))
			)
		vi.stubGlobal('fetch', fetchMock)
		const client = new QueryClient()
		const wrapper = ({ children }: { children: ReactNode }) => (
			<QueryClientProvider client={client}>{children}</QueryClientProvider>
		)
		const useStatusQuery = () =>
			useLivsvarigAFPQuery({ fnr: 'test-fnr', enabled: true })
		const appQuery = renderHook(useStatusQuery, { wrapper })

		await waitFor(() => expect(appQuery.result.current.isError).toBe(true))
		expect(fetchMock).toHaveBeenCalledTimes(1)

		const formQuery = renderHook(useStatusQuery, { wrapper })

		expect(fetchMock).toHaveBeenCalledTimes(1)
		expect(formQuery.result.current.isError).toBe(true)
		expect(appQuery.result.current.isLoading).toBe(false)
	})
})

describe('beregning med livsvarig AFP', () => {
	afterEach(() => vi.unstubAllGlobals())

	test('beregner direkte uten AFP-oppslag naar beloep ikke skal hentes', async () => {
		const response = { alderspensjonListe: [] }
		const fetchMock = vi
			.fn<typeof fetch>()
			.mockResolvedValueOnce(Response.json(response))
		vi.stubGlobal('fetch', fetchMock)

		const { result } = renderBeregningQuery(request, false)

		await waitFor(() => expect(result.current.isSuccess).toBe(true))
		expect(fetchMock).toHaveBeenCalledTimes(1)
		expect(fetchMock).toHaveBeenCalledWith(
			'/pensjon/kalkulator/api/intern/v2/pensjon/simulering',
			expect.objectContaining({ body: JSON.stringify(request) })
		)
		expect(result.current.data).toEqual(response)
	})

	test.each([
		['HTTP-feil', () => Promise.resolve(new Response(null, { status: 500 }))],
		['nettverksfeil', () => Promise.reject(new TypeError('Failed to fetch'))],
		['ugyldig JSON', () => Promise.resolve(new Response('invalid'))],
		['manglende AFP-data', () => Promise.resolve(Response.json({}))],
	])('estimerer AFP ved beloepfeil: %s', async (_name, afpResponse) => {
		const fetchMock = vi
			.fn<typeof fetch>()
			.mockImplementationOnce(afpResponse)
			.mockResolvedValueOnce(Response.json({ alderspensjon: [] }))
		vi.stubGlobal('fetch', fetchMock)

		const { result } = renderBeregningQuery()

		await waitFor(() => expect(result.current.isSuccess).toBe(true))
		expect(result.current.data?.livsvarigAfpBeloepFeilet).toBe(true)
		expect(result.current.data?.livsvarigAfpOppslagFeilet).toBe(false)
		expect(fetchMock).toHaveBeenCalledTimes(2)
		expect(JSON.parse(fetchMock.mock.calls[1][1]?.body as string)).toEqual({
			...request,
			simuleringstype: 'ALDERSPENSJON_MED_LIVSVARIG_OFFENTLIG_AFP',
			offentligAfp: undefined,
		})
	})

	test('simulerer AFP fra Nav ved flere TP-ordninger (503)', async () => {
		const fetchMock = vi
			.fn<typeof fetch>()
			.mockResolvedValueOnce(new Response(null, { status: 503 }))
			.mockResolvedValueOnce(Response.json({ alderspensjonListe: [] }))
		vi.stubGlobal('fetch', fetchMock)
		const { result } = renderBeregningQuery()
		await waitFor(() => expect(result.current.isSuccess).toBe(true))
		expect(result.current.data?.livsvarigAfpOppslagFeilet).toBe(true)
		expect(result.current.data?.livsvarigAfpBeloepFeilet).toBe(false)
		expect(JSON.parse(fetchMock.mock.calls[1][1]?.body as string)).toEqual(
			request
		)
	})

	test('beholder endringsberegning ved beloepfeil', async () => {
		const fetchMock = vi
			.fn<typeof fetch>()
			.mockResolvedValueOnce(new Response(null, { status: 500 }))
			.mockResolvedValueOnce(Response.json({ alderspensjonListe: [] }))
		vi.stubGlobal('fetch', fetchMock)
		const { result } = renderBeregningQuery({
			...request,
			simuleringstype: 'ENDRING_ALDERSPENSJON_MED_LIVSVARIG_OFFENTLIG_AFP',
		})
		await waitFor(() => expect(result.current.isSuccess).toBe(true))
		expect(JSON.parse(fetchMock.mock.calls[1][1]?.body as string)).toEqual({
			...request,
			simuleringstype: 'ENDRING_ALDERSPENSJON_MED_LIVSVARIG_OFFENTLIG_AFP',
			offentligAfp: undefined,
		})
	})

	test('beholder avslag fra vilkaarsproevingen ved estimert AFP', async () => {
		const fetchMock = vi
			.fn<typeof fetch>()
			.mockResolvedValueOnce(new Response(null, { status: 500 }))
			.mockResolvedValueOnce(
				Response.json({
					alderspensjonListe: [],
					vilkaarsproevingsresultat: { erInnvilget: false },
				})
			)
		vi.stubGlobal('fetch', fetchMock)
		const { result } = renderBeregningQuery()
		await waitFor(() => expect(result.current.isSuccess).toBe(true))
		expect(result.current.data?.vilkaarsproevingsresultat.erInnvilget).toBe(
			false
		)
		expect(result.current.data?.livsvarigAfpBeloepFeilet).toBe(true)
	})

	test.each([false, undefined])(
		'estimerer AFP når afpInnvilget er %s uten å bruke TP-beløpet',
		async (afpInnvilget) => {
			const fetchMock = vi
				.fn<typeof fetch>()
				.mockResolvedValueOnce(
					Response.json({
						afpInnvilget,
						maanedligBeloepListe: [{ virkningFom: '2030-01-01', beloep: 1000 }],
					})
				)
				.mockResolvedValueOnce(Response.json({ alderspensjonListe: [] }))
			vi.stubGlobal('fetch', fetchMock)

			const { result } = renderBeregningQuery()

			await waitFor(() => expect(result.current.isSuccess).toBe(true))
			expect(result.current.data?.livsvarigAfpBeloepFeilet).toBe(true)
			expect(JSON.parse(fetchMock.mock.calls[1][1]?.body as string)).toEqual({
				...request,
				offentligAfp: undefined,
			})
		}
	)

	test.each([
		{ maanedligBeloepListe: [] },
		{
			maanedligBeloepListe: [{ virkningFom: '2032-01-01', beloep: 1000 }],
		},
		{
			maanedligBeloepListe: [{ virkningFom: '2030-01-01', beloep: -1 }],
		},
	])(
		'rapporterer ugyldig innvilget AFP uten å starte simulering: %j',
		async ({ maanedligBeloepListe }) => {
			const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
				Response.json({
					afpInnvilget: true,
					maanedligBeloepListe,
				})
			)
			vi.stubGlobal('fetch', fetchMock)

			const { result } = renderBeregningQuery()

			await waitFor(() => expect(result.current.isError).toBe(true))
			expect(result.current.error?.message).toMatch(
				/Fant ikke AFP-beløp|Mangler gyldig dato eller beløp/
			)
			expect(fetchMock).toHaveBeenCalledTimes(1)
		}
	)

	test('bruker innvilget AFP ved vellykket oppslag', async () => {
		const fetchMock = vi
			.fn<typeof fetch>()
			.mockResolvedValueOnce(
				Response.json({
					afpInnvilget: true,
					maanedligBeloepListe: [{ virkningFom: '2030-01-01', beloep: 1000 }],
					tpOrdningNavn: 'Test TP',
				})
			)
			.mockResolvedValueOnce(Response.json({ alderspensjon: [] }))
		vi.stubGlobal('fetch', fetchMock)

		const { result } = renderBeregningQuery()

		await waitFor(() => expect(result.current.isSuccess).toBe(true))
		expect(result.current.data?.livsvarigAfpOppslagFeilet).toBeUndefined()
		expect(result.current.data?.livsvarigAfpTpOrdningNavn).toBe('Test TP')
		expect(
			JSON.parse(fetchMock.mock.calls[1][1]?.body as string)
		).toMatchObject({
			offentligAfp: {
				innvilgetLivsvarigAfpListe: [
					{ aarligBruttoBeloep: 12000, uttakFom: '2030-01-01' },
				],
			},
		})
	})

	test('rapporterer fortsatt feil fra selve beregningen', async () => {
		const fetchMock = vi
			.fn()
			.mockResolvedValueOnce(new Response(null, { status: 503 }))
			.mockResolvedValueOnce(new Response(null, { status: 500 }))
		vi.stubGlobal('fetch', fetchMock)

		const { result } = renderBeregningQuery()

		await waitFor(() => expect(result.current.isError).toBe(true))
		expect(result.current.error?.message).toContain(
			'Failed to calculate pension'
		)
	})
})
