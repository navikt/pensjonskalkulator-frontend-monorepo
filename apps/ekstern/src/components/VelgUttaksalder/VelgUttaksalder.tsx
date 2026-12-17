import clsx from 'clsx'
import React from 'react'
import { FormattedMessage, useIntl } from 'react-intl'

import { Button, Chips, Heading } from '@navikt/ds-react'

import { useAppDispatch, useAppSelector } from '@/state/hooks'
import {
  selectCurrentSimulation,
  selectNedreAldersgrense,
  selectOevreAldersgrense,
} from '@/state/userInput/selectors'
import { userInputActions } from '@/state/userInput/userInputSlice'
import { UTTAKSALDRE_PER_UTVIDELSE, unformatUttaksalder } from '@/utils/alder'
import { logger } from '@/utils/logging'

import { getFormaterteAldere } from './utils'

import styles from './VelgUttaksalder.module.scss'

interface Props {
  tidligstMuligUttak?: Alder
}

export const VelgUttaksalder: React.FC<Props> = ({ tidligstMuligUttak }) => {
  const intl = useIntl()
  const dispatch = useAppDispatch()
  const pinRef = React.useRef<HTMLDivElement>(null)
  const [utvidetTilAar, setUtvidetTilAar] = React.useState(0)
  const fokuserAar = React.useRef<number | null>(null)

  const { uttaksalder } = useAppSelector(selectCurrentSimulation)

  const nedreAldersgrense = useAppSelector(selectNedreAldersgrense)
  const oevreAldersgrense = useAppSelector(selectOevreAldersgrense)
  const start = tidligstMuligUttak ?? nedreAldersgrense
  if (!start) {
    return null
  }
  const sisteAar = Math.max(
    start.aar,
    oevreAldersgrense?.aar ?? 0,
    uttaksalder?.aar ?? 0,
    utvidetTilAar
  )

  const formaterteAldere = getFormaterteAldere(intl, start, {
    aar: sisteAar,
    maaneder: 0,
  })

  const onAlderClick = (formatertAlder: string) => {
    // TODO: fjern når amplitude er ikke i bruk lenger
    logger('chip valgt', {
      tekst: 'Velg uttaksalder',
      data: formatertAlder,
    })
    logger('chip valgt', {
      tekst: 'Velg uttaksalder',
      chipVerdi: formatertAlder,
    })
    const alder = unformatUttaksalder(formatertAlder)
    dispatch(userInputActions.setCurrentSimulationUttaksalder(alder))
    pinRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <div className={styles.wrapper}>
      <div className={styles.wrapperCard}>
        <span ref={pinRef} className={styles.pin} />
        <Heading size="xsmall" level="2">
          <FormattedMessage id="velguttaksalder.title" />
        </Heading>

        <Chips
          className={clsx(styles.chipsWrapper, styles.chipsWrapper__hasGap)}
        >
          {formaterteAldere.map((alderChip) => {
            const { aar, maaneder } = unformatUttaksalder(alderChip)
            return (
              <Chips.Toggle
                selected={
                  uttaksalder?.aar === aar && uttaksalder?.maaneder === maaneder
                }
                checkmark={formaterteAldere.length < 3}
                key={alderChip}
                ref={(element) => {
                  if (element && fokuserAar.current === aar) {
                    element.focus()
                    fokuserAar.current = null
                  }
                }}
                onClick={() => onAlderClick(alderChip)}
              >
                {alderChip}
              </Chips.Toggle>
            )
          })}
        </Chips>
        <Button
          type="button"
          size="small"
          variant="tertiary"
          className={styles.visFlereAldere}
          onClick={() => {
            fokuserAar.current = sisteAar + 1
            setUtvidetTilAar(sisteAar + UTTAKSALDRE_PER_UTVIDELSE)
          }}
        >
          <FormattedMessage id="velguttaksalder.vis_flere" />
        </Button>
      </div>
    </div>
  )
}
