import { describe, expect, it } from 'vitest'

import { personMock } from '@/mocks'
import { userInputInitialState } from '@/state/userInput/userInputSlice'
import { render, screen, userEvent } from '@/test-utils'

import { VelgUttaksalder } from '../VelgUttaksalder'

describe('VelgUttaksalder', () => {
  const uttaksalder: Alder = {
    aar: 62,
    maaneder: 10,
  }

  const mockedState = {
    userInput: {
      ...userInputInitialState,
    },
  }

  it('viser riktige aldere når uttaksalder ikke er angitt', async () => {
    render(<VelgUttaksalder tidligstMuligUttak={undefined} />, {
      // @ts-ignore
      preloadedState: {
        ...mockedState,
      },
      preloadedApiState: { getPerson: personMock },
    })
    expect(
      await screen.findAllByRole('button', { pressed: false })
    ).toHaveLength(14)
  })

  it('viser tidligste uttaksalder over 75 og legger til fem år om gangen', async () => {
    const user = userEvent.setup()
    render(<VelgUttaksalder tidligstMuligUttak={{ aar: 76, maaneder: 3 }} />, {
      preloadedApiState: { getPerson: personMock },
    })

    expect(screen.getAllByRole('button', { pressed: false })).toHaveLength(1)
    expect(
      screen.getByRole('button', { name: /76 alder.aar.*3 alder.md/ })
    ).toBeVisible()

    const visFlere = screen.getByRole('button', {
      name: 'velguttaksalder.vis_flere',
    })
    await user.click(visFlere)
    expect(screen.getByRole('button', { name: '77 alder.aar' })).toHaveFocus()
    expect(screen.getByRole('button', { name: '81 alder.aar' })).toBeVisible()
    expect(
      screen.queryByRole('button', { name: '82 alder.aar' })
    ).not.toBeInTheDocument()

    await user.click(visFlere)
    await user.click(screen.getByRole('button', { name: '86 alder.aar' }))
    expect(
      screen.getByRole('button', { name: '86 alder.aar', pressed: true })
    ).toBeVisible()
  })

  it('oppdaterer valgt knapp når brukeren velger en alder', async () => {
    const user = userEvent.setup()

    const getProps = () => ({
      tidligstMuligUttak: uttaksalder,
    })

    const { rerender } = render(<VelgUttaksalder {...getProps()} />, {
      // @ts-ignore
      preloadedState: {
        ...mockedState,
      },
      preloadedApiState: { getPerson: personMock },
    })

    await user.click(screen.getByText('65 alder.aar', { exact: false }))

    expect(window.HTMLElement.prototype.scrollIntoView).toHaveBeenCalled() // eslint-disable-line @typescript-eslint/unbound-method

    rerender(<VelgUttaksalder {...getProps()} />)
    expect(screen.getByRole('button', { pressed: true })).toHaveTextContent(
      '65 alder.aar'
    )

    rerender(<VelgUttaksalder {...getProps()} />)
    expect(screen.getByText('72 alder.aar', { exact: false })).toBeVisible()

    await user.click(screen.getByText('72 alder.aar', { exact: false }))

    rerender(<VelgUttaksalder {...getProps()} />)
    expect(screen.getByRole('button', { pressed: true })).toHaveTextContent(
      '72 alder.aar'
    )
  })
})
