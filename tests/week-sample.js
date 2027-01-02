// An invented week for two invented people, for the tests of the week plan. 2027-02-01 is a Monday.
const item = (name, grams, kcal100 = 100, protein100 = 5, extra = {}) => ({
  name, grams, kcal100, protein100, carbs100: 10, fat100: 2, from: 'ai', ...extra,
});

export const sampleWeek = (change) => {
  const week = {
    app: 'food', kind: 'week', version: 1, name: 'Woche 1', start: '2027-02-01',
    people: [{ id: 'a', name: 'Anna' }, { id: 'b', name: 'Ben' }],
    dishes: [
      {
        id: 'brei', name: 'Testbrei', minutes: 5, steps: ['Alles verrühren.'],
        portions: {
          a: { items: [item('Testflocken', 50, 370, 13), item('Testmilch', 200, 64, 3, { count: 1, unit: 'Glas' })] },
          b: { items: [item('Testflocken', 80, 370, 13), item('Testmilch', 300, 64, 3, { count: 1.5, unit: 'Glas' })] },
        },
      },
      {
        id: 'topf', name: 'Testtopf', minutes: 40, steps: ['Gemüse schneiden.', 'Alles kochen.'],
        portions: {
          a: { items: [item('Testkartoffel', 250, 70, 2), item('Testschinken', 40, 110, 20, { count: 2, unit: 'Scheibe' }),
            item('Testgewürz', 1, 100, 5, { count: 0.5, unit: 'TL' })] },
          b: { name: 'Testtopf ohne Schinken', items: [item('Testkartoffel', 350, 70, 2), item('Testgewürz', 2)] },
        },
      },
      { id: 'solo', name: 'Testsnack', portions: { b: { items: [item('Testnuss', 30, 600, 20)] } } },
    ],
    days: [
      {
        day: '2027-02-01', notes: ['Abends Kartoffeln für morgen kochen'],
        meals: [
          { slot: 'breakfast', dish: 'brei' }, { slot: 'lunch', dish: 'topf', cook: '2027-01-31' },
          { slot: 'dinner', dish: 'brei' }, { slot: 'snack', dish: 'solo' },
        ],
      },
      { day: '2027-02-02', meals: [{ slot: 'lunch', dish: 'topf', cook: '2027-01-31' }] },
      { day: '2027-02-03', meals: [{ slot: 'lunch', dish: 'topf', cook: '2027-01-31' }, { slot: 'dinner', dish: 'brei' }] },
    ],
    shopping: ['2027-01-30', '2027-02-03'],
    goods: [
      { name: 'Testkartoffeln', shelf: 'produce', items: ['Testkartoffel'], each: 80, first: true },
      { name: 'Testmilch', shelf: 'chilled', unit: 'ml' },
      { name: 'Testflocken', shelf: 'dry', home: true, factor: 1 },
    ],
    extras: [{ name: 'Obst für zwischendurch', amount: '1 kg', shelf: 'produce', day: '2027-01-30' }],
  };
  change?.(week);
  return week;
};
