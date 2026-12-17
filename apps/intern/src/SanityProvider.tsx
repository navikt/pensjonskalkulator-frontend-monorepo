import {
	type AlertQueryResult,
	type ForbeholdAvsnittQueryResult,
	type KortforbeholdQueryResult,
	SanityContext,
	createSanityAppClient,
} from '@pensjonskalkulator-frontend-monorepo/sanity'
import { useQuery } from '@tanstack/react-query'
import { type ReactNode, useMemo } from 'react'
import { IntlProvider } from 'react-intl'

const hostname = window.location.hostname
const isStaging =
	hostname === 'staging-intern-pensjonskalkulator.ansatt.dev.nav.no' ||
	hostname === 'staging-pensjonskalkulator-frontend-intern.ansatt.dev.nav.no'
const dataset =
	!isStaging && (hostname.includes('.dev') || hostname.includes('localhost'))
		? 'development'
		: 'production'

const sanityClient = createSanityAppClient({
	projectId: 'g2by7q6m',
	dataset,
})

const alertQuery = `*[_type == "alert"]{name,type,status,infoCardStatus,overskrift,buttonLabel,innhold}`
const forbeholdAvsnittQuery = `*[_type == "forbeholdAvsnitt" && language == "nb" && visIntern == true] | order(order asc) | {_id,overskrift,"innhold":innholdIntern,alltidSynlig,vilkaar}`
const kortforbeholdQuery = `*[_type == "kortforbehold" && language == "nb"]{name,innhold}`

const SANITY_TIMEOUT_MS = 10_000

async function fetchSanity<T>(query: string): Promise<T> {
	const controller = new AbortController()
	const timeoutId = window.setTimeout(
		() => controller.abort(),
		SANITY_TIMEOUT_MS
	)

	try {
		return await sanityClient.fetch<T>(query, {}, { signal: controller.signal })
	} finally {
		window.clearTimeout(timeoutId)
	}
}

function useSanityQueries() {
	const alerts = useQuery({
		queryKey: ['sanityAlerts'],
		queryFn: () => fetchSanity<AlertQueryResult>(alertQuery),
		retry: false,
	})

	const forbehold = useQuery({
		queryKey: ['sanityForbehold'],
		queryFn: () =>
			fetchSanity<ForbeholdAvsnittQueryResult>(forbeholdAvsnittQuery),
		retry: false,
	})

	const kortforbehold = useQuery({
		queryKey: ['sanityKortforbehold'],
		queryFn: () => fetchSanity<KortforbeholdQueryResult>(kortforbeholdQuery),
		retry: false,
	})

	return { alerts, forbehold, kortforbehold }
}

export function useSanityStatus() {
	const queries = Object.values(useSanityQueries())

	return {
		isLoading: queries.some((query) => query.isLoading),
		isError: queries.some((query) => query.isError),
	}
}

interface Props {
	children: ReactNode
}

export function SanityProvider({ children }: Props) {
	const {
		alerts: { data: alertsData },
		forbehold: { data: forbeholdData },
		kortforbehold: { data: kortforbeholdResult },
	} = useSanityQueries()

	const alertData = useMemo(
		() =>
			Object.fromEntries(
				(alertsData ?? []).map((alert) => [alert.name, alert])
			),
		[alertsData]
	)

	const kortforbeholdData = useMemo(
		() =>
			Object.fromEntries(
				(kortforbeholdResult ?? []).map((kortforbehold) => [
					kortforbehold.name,
					kortforbehold,
				])
			),
		[kortforbeholdResult]
	)

	return (
		<IntlProvider locale="nb" messages={{}}>
			<SanityContext.Provider
				value={{
					alertData,
					forbeholdAvsnittData: forbeholdData ?? [],
					kortforbeholdData,
					guidePanelData: {},
					readMoreData: {},
					isSanityLoading: false,
				}}
			>
				{children}
			</SanityContext.Provider>
		</IntlProvider>
	)
}
