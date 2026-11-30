import { attackedCells, orthogonalCells, touchingCells, validateRegions } from '../board';
import { FIVE, puzzleFrom } from '../__fixtures__/puzzles';

describe('neighbours', () => {
  it('lists touching cells including diagonals, clipped at edges', () => {
    expect(touchingCells(5, 0).sort((a, b) => a - b)).toEqual([1, 5, 6]);
    expect(touchingCells(5, 12)).toHaveLength(8);
    expect(touchingCells(5, 24).sort((a, b) => a - b)).toEqual([18, 19, 23]);
  });

  it('lists orthogonal cells only', () => {
    expect(orthogonalCells(5, 12).sort((a, b) => a - b)).toEqual([7, 11, 13, 17]);
    expect(orthogonalCells(5, 4).sort((a, b) => a - b)).toEqual([3, 9]);
  });
});

describe('attackedCells', () => {
  it('covers the row, column, region and touching cells, but not the cell itself', () => {
    // Cell 0 is region A, which is all of row 0 plus (1,0) and (2,0).
    const attacked = new Set(attackedCells(FIVE, 0));
    expect(attacked.has(0)).toBe(false);
    for (const i of [1, 2, 3, 4, 5, 10, 15, 20, 6]) expect(attacked.has(i)).toBe(true);
    expect(attacked.has(12)).toBe(false);
    expect(attacked.has(24)).toBe(false);
  });
});

describe('validateRegions', () => {
  it('accepts a well-formed map', () => {
    expect(validateRegions(FIVE)).toBe(true);
  });

  it('rejects a disconnected region', () => {
    expect(validateRegions(puzzleFrom(['ABA', 'BBC', 'CCC']))).toBe(false);
  });

  it('rejects a missing region and out-of-range ids', () => {
    expect(validateRegions(puzzleFrom(['AAA', 'BBB', 'BBB']))).toBe(false);
    expect(validateRegions(puzzleFrom(['AAD', 'BBB', 'CCC']))).toBe(false);
  });

  it('rejects the wrong number of cells', () => {
    expect(validateRegions({ size: 3, regions: [0, 1, 2] })).toBe(false);
  });
});
