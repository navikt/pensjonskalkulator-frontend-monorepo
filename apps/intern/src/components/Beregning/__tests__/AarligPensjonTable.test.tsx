import { render, screen, within } from '@testing-library/react'
import { expect, test } from 'vitest'

import { defaultBeregningFormData } from '../../../api/beregningTypes'
import { AarligPensjonTable } from '../AarligPensjonTable'

test('viser AFP-kolonnen med 0 kr når den er valgt, og skjuler den ellers', () => {
	const props = {
		alderspensjonListe: [{ alderAar: 65, beloep: 120000 }],
		privatAfpListe: [
			{
				alderAar: 65,
				aarligBeloep: 0,
				kompensasjonstillegg: 0,
				kronetillegg: 0,
				livsvarig: 0,
			},
		],
		heltUttakAlder: { aar: 65, maaneder: 0 },
	}
	const { rerender } = render(
		<AarligPensjonTable
			{...props}
			aktivBeregning={{ ...defaultBeregningFormData, afp: 'ja_privat' }}
		/>
	)

	expect(
		screen.getByRole('columnheader', { name: 'Avtalefestet pensjon' })
	).toBeVisible()
	expect(
		within(screen.getByRole('table')).getAllByRole('cell', { name: '0' })[0]
	).toBeVisible()

	rerender(
		<AarligPensjonTable
			{...props}
			privatAfpListe={[]}
			aktivBeregning={{ ...defaultBeregningFormData, afp: 'ja_privat' }}
		/>
	)

	expect(
		screen.queryByRole('columnheader', { name: 'Avtalefestet pensjon' })
	).not.toBeInTheDocument()

	rerender(
		<AarligPensjonTable
			{...props}
			privatAfpListe={[{ ...props.privatAfpListe[0], aarligBeloep: 24000 }]}
			aktivBeregning={{ ...defaultBeregningFormData, afp: 'nei' }}
		/>
	)

	expect(
		screen.queryByRole('columnheader', { name: 'Avtalefestet pensjon' })
	).not.toBeInTheDocument()
	expect(
		screen.queryByRole('cell', { name: /144\s000/ })
	).not.toBeInTheDocument()
})
