import { describe, expect, it } from 'vitest'
import { paymentRows } from '~/services/payment-report'

describe('payment report duration formatting', () => {
  it.each([
    [0, '00:00'],
    [65, '01:05'],
    [3661, '01:01:01'],
    ['125', '02:05'],
  ])('formats %s seconds as %s', (seconds, expected) => {
    const { rows } = paymentRows({
      pay_rate: 18,
      ratings: [
        {
          id: 1,
          name: 'Synthetic client',
          total_calls: 1,
          total_call_duration: seconds,
          total_rating_time: seconds,
        },
      ],
    })
    expect(rows[0]).toMatchObject({
      total_call_duration: expected,
      total_rating_time: expected,
    })
    expect(rows[1]).toMatchObject({
      total_call_duration: expected,
      total_rating_time: expected,
    })
  })
})
