import { expect, it } from 'vitest';

import { SevenBag } from './bag';

it('returns every tetromino kind exactly once per bag', () => {
  const bag = new SevenBag(() => 0.5);
  const firstBag = Array.from({ length: 7 }, () => bag.next());

  expect(firstBag.sort()).toEqual(['I', 'J', 'L', 'O', 'S', 'T', 'Z']);
});
