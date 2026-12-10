import type { PersonInternV1 } from '@pensjonskalkulator-frontend-monorepo/types'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { FormProvider, useForm } from 'react-hook-form'
import { IntlProvider } from 'react-intl'
import { afterEach, describe, expect, test, vi } from 'vitest'

import {
	type BeregningFormData,
	defaultBeregningFormData,
} from '../../api/beregningTypes'
import { useBeregningContext } from '../BeregningContext'
import { BeregningForm } from './BeregningForm'

const state = vi.hoisted(() => ({
	statusFeilet: false,
	harLivsvarigOffentligAfp: false,
	submitBeregning: vi.fn(),
}))

vi.mock('../../api/queries', () => ({
	useGrunnbeloepQuery: () => ({}),
	useLivsvarigAFPQuery: () => ({
		data: state.statusFeilet
			? undefined
			: {
					harLivsvarigOffentligAfp: state.harLivsvarigOffentligAfp,
				},
		isError: state.statusFeilet,
	}),
}))
vi.mock('../BeregningContext', () => ({ useBeregningContext: vi.fn() }))
vi.mock('../Alerts/SanityAlert', () => ({
	SanityAlert: ({ id }: { id: string }) => (
		<div role="alert" data-testid={id} />
	),
}))
vi.mock('../UtenlandsOpphold/UtenlandsOpphold', () => ({
	UtenlandsOpphold: () => null,
}))
vi.mock('../Gjenlevenderett/Gjenlevenderett', () => ({
	Gjenlevenderett: () => null,
}))
vi.mock('./useFormValidation', () => ({
	useFormValidation: () => ({ validate: () => ({}) }),
}))

function TestForm({
	oppslagFeilet,
	beloepFeilet = false,
	offentligAfp = true,
	erApoteker = false,
	ufoeretrygdgrad = 0,
}: {
	oppslagFeilet: boolean
	beloepFeilet?: boolean
	offentligAfp?: boolean
	erApoteker?: boolean | null
	ufoeretrygdgrad?: number
}) {
	const form = useForm<BeregningFormData>({
		defaultValues: {
			...defaultBeregningFormData,
			afp: offentligAfp ? 'ja_offentlig' : 'nei',
		},
	})
	vi.mocked(useBeregningContext).mockReturnValue({
		form,
		aktivBeregning: null,
		isDirty: false,
		beregning:
			oppslagFeilet || beloepFeilet
				? {
						alderspensjonListe: [],
						opptjeningListe: [],
						vilkaarsproevingsresultat: { erInnvilget: true },
						livsvarigAfpOppslagFeilet: oppslagFeilet,
						livsvarigAfpBeloepFeilet: beloepFeilet,
					}
				: undefined,
		isBeregningLoading: false,
		beregningError: null,
		fnr: 'test-fnr',
		enhetsid: undefined,
		person: {
			foedselsdato: '1964-01-01',
			sivilstatus: 'UGIFT',
			pensjoneringAldre: {
				normertPensjoneringsalder: { aar: 67, maaneder: 0 },
				nedreAldersgrense: { aar: 62, maaneder: 0 },
			},
		} as PersonInternV1,
		vedtak: ufoeretrygdgrad ? { harVedtak: false, ufoeretrygdgrad } : undefined,
		omstillingsstoenad: undefined,
		erApoteker,
		submitBeregning: state.submitBeregning,
		resetForm: vi.fn(),
	})
	return (
		<IntlProvider locale="nb">
			<FormProvider {...form}>
				<BeregningForm />
			</FormProvider>
		</IntlProvider>
	)
}

describe('varsel ved feil i AFP-oppslag', () => {
	afterEach(() => {
		cleanup()
		vi.clearAllMocks()
	})

	test.each([
		{
			statusFeilet: true,
			harLivsvarigOffentligAfp: false,
			oppslagFeilet: false,
			beloepFeilet: false,
			alertId: 'afp.klarte-ikke-sjekke-livsvarig',
		},
		{
			statusFeilet: false,
			harLivsvarigOffentligAfp: true,
			oppslagFeilet: true,
			beloepFeilet: false,
			alertId: 'afp.klarte-ikke-sjekke-livsvarig',
		},
	])(
		'viser varsel under formaalsvarselet og tillater beregning: %j',
		(scenario) => {
			Object.assign(state, scenario)
			render(
				<TestForm
					oppslagFeilet={scenario.oppslagFeilet}
					beloepFeilet={scenario.beloepFeilet}
				/>
			)

			const info = screen.getByTestId('beregning.livsvarig-AFP-forvaltes-ikke')
			const warning = screen.getByTestId(scenario.alertId)
			const otherAlertId = scenario.beloepFeilet
				? 'afp.klarte-ikke-sjekke-livsvarig'
				: 'afp.klarte-ikke-hente-beløp-livsvarig'
			expect(screen.queryByTestId(otherAlertId)).not.toBeInTheDocument()
			expect(info.nextElementSibling).toBe(warning)
			const button = screen.getByRole('button', { name: 'Beregn pensjon' })
			expect(button).toBeEnabled()
			fireEvent.click(button)
			expect(state.submitBeregning).toHaveBeenCalledOnce()
		}
	)

	test('viser ikke beløpvarsel i skjemaet når AFP estimeres i resultatet', () => {
		state.statusFeilet = false
		state.harLivsvarigOffentligAfp = true
		render(<TestForm oppslagFeilet={false} beloepFeilet />)

		expect(
			screen.queryByTestId('afp.klarte-ikke-hente-beløp-livsvarig')
		).not.toBeInTheDocument()
		expect(
			screen.queryByTestId('afp.klarte-ikke-sjekke-livsvarig')
		).not.toBeInTheDocument()
		const button = screen.getByRole('button', { name: 'Beregn pensjon' })
		expect(button).toBeEnabled()
		fireEvent.click(button)
		expect(state.submitBeregning).toHaveBeenCalledOnce()
	})

	test('viser varselet straks offentlig AFP velges etter feilet vedtakssjekk', () => {
		state.statusFeilet = true
		state.harLivsvarigOffentligAfp = false
		render(<TestForm oppslagFeilet={false} offentligAfp={false} />)

		expect(
			screen.queryByTestId('afp.klarte-ikke-sjekke-livsvarig')
		).not.toBeInTheDocument()

		fireEvent.click(screen.getByRole('radio', { name: 'Ja, offentlig' }))

		const info = screen.getByTestId('beregning.livsvarig-AFP-forvaltes-ikke')
		expect(info.nextElementSibling).toBe(
			screen.getByTestId('afp.klarte-ikke-sjekke-livsvarig')
		)
		expect(state.submitBeregning).not.toHaveBeenCalled()
		expect(screen.getByRole('button', { name: 'Beregn pensjon' })).toBeEnabled()

		fireEvent.click(screen.getByRole('radio', { name: 'Nei' }))
		expect(
			screen.queryByTestId('afp.klarte-ikke-sjekke-livsvarig')
		).not.toBeInTheDocument()
	})

	test('viser UT-varselet mellom formaalsvarselet og apotekervarselet', () => {
		state.statusFeilet = false
		state.harLivsvarigOffentligAfp = false
		render(
			<TestForm oppslagFeilet={false} erApoteker={null} ufoeretrygdgrad={100} />
		)

		expect(
			screen
				.getAllByRole('alert')
				.map((alert) => alert.getAttribute('data-testid'))
		).toEqual([
			'beregning.livsvarig-AFP-forvaltes-ikke',
			'beregning.ufoeretrygd-med-sim-ap-og-afp-privat',
			'apoteker.beregning-med-afp-feil',
		])
	})

	test('viser ikke varselet etter vellykket oppslag', () => {
		state.statusFeilet = false
		state.harLivsvarigOffentligAfp = true
		render(<TestForm oppslagFeilet={false} />)
		expect(
			screen.queryByTestId('afp.klarte-ikke-sjekke-livsvarig')
		).not.toBeInTheDocument()
	})

	test('viser ikke varselet naar offentlig AFP ikke er valgt', () => {
		state.statusFeilet = true
		state.harLivsvarigOffentligAfp = false
		render(<TestForm oppslagFeilet={true} offentligAfp={false} />)
		expect(
			screen.queryByTestId('afp.klarte-ikke-sjekke-livsvarig')
		).not.toBeInTheDocument()
	})
})
