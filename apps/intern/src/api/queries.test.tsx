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
		{
			status: 500,
			feil: 'Response not OK',
			forventetRequest: {
				...request,
				simuleringstype: 'ALDERSPENSJON',
				offentligAfp: undefined,
			},
		},
		{ status: 503, feil: '503', forventetRequest: request },
	])(
		'velger riktig simulering ved HTTP $status',
		async ({ status, feil, forventetRequest }) => {
			const fetchMock = vi
				.fn<typeof fetch>()
				.mockResolvedValueOnce(new Response(null, { status }))
				.mockResolvedValueOnce(Response.json({ alderspensjonListe: [] }))
			vi.stubGlobal('fetch', fetchMock)

			const { result } = renderBeregningQuery()

			await waitFor(() => expect(result.current.isSuccess).toBe(true))
			expect(result.current.data?.livsvarigAfpBeloepFeil).toBe(feil)
			expect(result.current.data?.livsvarigAfpIkkeInnvilget).toBeUndefined()
			expect(JSON.parse(fetchMock.mock.calls[1][1]?.body as string)).toEqual(
				forventetRequest
			)
		}
	)

	test('beholder endringsberegning når AFP ikke er innvilget', async () => {
		const fetchMock = vi
			.fn<typeof fetch>()
			.mockResolvedValueOnce(Response.json({ afpStatus: 'SOEKT' }))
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
			.mockResolvedValueOnce(Response.json({ afpStatus: 'SOEKT' }))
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
		expect(result.current.data?.livsvarigAfpIkkeInnvilget).toBe(true)
	})

	test.each(['SOEKT', 'AVSLAG', 'IKKE_SOEKT', 'UKJENT', undefined])(
		'estimerer AFP ved status %s uten å bruke TP-beløpet',
		async (afpStatus) => {
			const fetchMock = vi
				.fn<typeof fetch>()
				.mockResolvedValueOnce(
					Response.json({
						afpStatus,
						afpInnvilget: true,
						maanedligBeloepListe: [{ virkningFom: '2030-01-01', beloep: 1000 }],
					})
				)
				.mockResolvedValueOnce(Response.json({ alderspensjonListe: [] }))
			vi.stubGlobal('fetch', fetchMock)

			const { result } = renderBeregningQuery()

			await waitFor(() => expect(result.current.isSuccess).toBe(true))
			expect(result.current.data?.livsvarigAfpIkkeInnvilget).toBe(true)
			expect(JSON.parse(fetchMock.mock.calls[1][1]?.body as string)).toEqual({
				...request,
				offentligAfp: undefined,
			})
		}
	)

	test.each([
		{ maanedligBeloepListe: [] },
		{ maanedligBeloepListe: null },
		{ maanedligBeloepListe: undefined },
	])(
		'beholder endringsberegning uten AFP ved manglende innvilget beløp: %j',
		async ({ maanedligBeloepListe }) => {
			const fetchMock = vi
				.fn<typeof fetch>()
				.mockResolvedValueOnce(
					Response.json({
						afpStatus: 'INNVILGET',
						maanedligBeloepListe,
					})
				)
				.mockResolvedValueOnce(Response.json({ alderspensjonListe: [] }))
			vi.stubGlobal('fetch', fetchMock)

			const { result } = renderBeregningQuery({
				...request,
				simuleringstype: 'ENDRING_ALDERSPENSJON_MED_LIVSVARIG_OFFENTLIG_AFP',
			})

			await waitFor(() => expect(result.current.isSuccess).toBe(true))
			expect(result.current.data?.livsvarigAfpBeloepFeil).toBe(
				'Response not OK'
			)
			expect(JSON.parse(fetchMock.mock.calls[1][1]?.body as string)).toEqual({
				...request,
				simuleringstype: 'ENDRING_ALDERSPENSJON',
				offentligAfp: undefined,
			})
		}
	)

	test('bruker innvilget AFP ved vellykket oppslag', async () => {
		const fetchMock = vi
			.fn<typeof fetch>()
			.mockResolvedValueOnce(
				Response.json({
					afpStatus: 'INNVILGET',
					afpInnvilget: false,
					maanedligBeloepListe: [{ virkningFom: '2030-01-01', beloep: 1000 }],
					tpOrdningNavn: 'Test TP',
				})
			)
			.mockResolvedValueOnce(Response.json({ alderspensjon: [] }))
		vi.stubGlobal('fetch', fetchMock)

		const { result } = renderBeregningQuery()

		await waitFor(() => expect(result.current.isSuccess).toBe(true))
		expect(result.current.data?.livsvarigAfpIkkeInnvilget).toBeUndefined()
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
			.mockResolvedValueOnce(Response.json({ afpStatus: 'SOEKT' }))
			.mockResolvedValueOnce(new Response(null, { status: 500 }))
		vi.stubGlobal('fetch', fetchMock)

		const { result } = renderBeregningQuery()

		await waitFor(() => expect(result.current.isError).toBe(true))
		expect(result.current.error?.message).toContain(
			'Failed to calculate pension'
		)
	})
})
