import { createSanityAppClient } from '@pensjonskalkulator-frontend-monorepo/sanity'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { fetchMock } = vi.hoisted(() => ({ fetchMock: vi.fn() }))

vi.mock(
	'@pensjonskalkulator-frontend-monorepo/sanity',
	async (importOriginal) => ({
		...(await importOriginal<
			typeof import('@pensjonskalkulator-frontend-monorepo/sanity')
		>()),
		createSanityAppClient: vi.fn(() => ({ fetch: fetchMock })),
	})
)

describe('SanityProvider dataset', () => {
	beforeEach(() => vi.resetModules())
	afterEach(() => {
		vi.unstubAllGlobals()
		vi.clearAllMocks()
	})

	it.each([
		{
			hostname: 'staging-intern-pensjonskalkulator.ansatt.dev.nav.no',
			dataset: 'production',
		},
		{
			hostname: 'staging-pensjonskalkulator-frontend-intern.ansatt.dev.nav.no',
			dataset: 'production',
		},
		{
			hostname: 'pensjonskalkulator.ansatt.nav.no',
			dataset: 'production',
		},
		{
			hostname: 'pensjonskalkulator.intern.nav.no',
			dataset: 'production',
		},
		{
			hostname: 'test-intern-pensjonskalkulator.ansatt.dev.nav.no',
			dataset: 'development',
		},
		{ hostname: 'localhost', dataset: 'development' },
	])('uses $dataset for $hostname', async ({ hostname, dataset }) => {
		vi.stubGlobal('window', { location: { hostname } })

		await import('./SanityProvider')

		expect(createSanityAppClient).toHaveBeenCalledExactlyOnceWith({
			projectId: 'g2by7q6m',
			dataset,
		})
	})
})

describe('useSanityStatus', () => {
	const renderStatus = async () => {
		const { useSanityStatus } = await import('./SanityProvider')
		const queryClient = new QueryClient({
			defaultOptions: {
				queries: { retry: (failureCount) => failureCount < 1 },
			},
		})
		const wrapper = ({ children }: { children: ReactNode }) => (
			<QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
		)
		return renderHook(() => useSanityStatus(), { wrapper })
	}

	afterEach(() => {
		vi.useRealTimers()
		fetchMock.mockReset()
	})

	it('gir feil når Sanity ikke svarer innen 10 sekunder', async () => {
		vi.useFakeTimers()
		fetchMock.mockImplementation(
			(_query: string, _params: object, { signal }: { signal: AbortSignal }) =>
				new Promise((_resolve, reject) => {
					signal.addEventListener('abort', () =>
						reject(new DOMException('Aborted', 'AbortError'))
					)
				})
		)

		const { result } = await renderStatus()
		const signals = () =>
			fetchMock.mock.calls.map(
				(call) => (call[2] as { signal: AbortSignal }).signal.aborted
			)

		await act(() => vi.advanceTimersByTimeAsync(9_999))
		expect(signals()).toEqual([false, false, false])
		expect(result.current).toEqual({ isLoading: true, isError: false })

		await act(() => vi.advanceTimersByTimeAsync(1))
		expect(signals()).toEqual([true, true, true])

		await act(() => vi.advanceTimersByTimeAsync(100))
		expect(result.current).toEqual({ isLoading: false, isError: true })
		expect(fetchMock).toHaveBeenCalledTimes(3)
	})

	it('gir feil når Sanity svarer med feilstatus', async () => {
		fetchMock
			.mockResolvedValueOnce([])
			.mockRejectedValueOnce(
				Object.assign(new Error('Internal Server Error'), { statusCode: 500 })
			)
			.mockResolvedValueOnce([])

		const { result } = await renderStatus()

		await waitFor(() =>
			expect(result.current).toEqual({ isLoading: false, isError: true })
		)
		expect(fetchMock).toHaveBeenCalledTimes(3)
	})

	it('gir verken lasting eller feil når alle spørringer lykkes', async () => {
		fetchMock.mockResolvedValue([])

		const { result } = await renderStatus()

		await waitFor(() =>
			expect(result.current).toEqual({ isLoading: false, isError: false })
		)
	})
})
