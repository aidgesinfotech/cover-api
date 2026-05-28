/** Root categories only — no "Shop" / "Phone Covers" wrappers (covers-only store). */
export const NESTED_CATEGORY_ROOTS = [
  {
    name: 'By Design',
    sort_order: 1,
    children: [
      {
        name: 'Printed',
        sort_order: 1,
        children: [
          {
            name: 'Floral',
            sort_order: 1,
            children: [
              { name: 'Vintage Floral', sort_order: 1, children: [] },
              { name: 'Tropical Prints', sort_order: 2, children: [] },
            ],
          },
          { name: 'Abstract', sort_order: 2, children: [] },
          { name: 'Typography', sort_order: 3, children: [] },
        ],
      },
      { name: 'Custom Upload', sort_order: 2, children: [] },
      { name: 'Anime & Pop Culture', sort_order: 3, children: [] },
    ],
  },
  {
    name: 'By Finish',
    sort_order: 2,
    children: [
      { name: 'Matte', sort_order: 1, children: [] },
      { name: 'Glossy', sort_order: 2, children: [] },
      { name: 'Glitter', sort_order: 3, children: [] },
    ],
  },
  {
    name: 'New Arrivals',
    sort_order: 3,
    children: [
      { name: 'This Week', sort_order: 1, children: [] },
      { name: 'Trending Now', sort_order: 2, children: [] },
    ],
  },
  {
    name: 'Offers',
    sort_order: 4,
    children: [
      { name: 'Under ₹299', sort_order: 1, children: [] },
      { name: 'Bundle Deals', sort_order: 2, children: [] },
    ],
  },
];
