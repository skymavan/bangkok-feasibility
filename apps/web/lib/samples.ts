import type { Ring } from "@/lib/plot";

export interface SampleFrontage {
  edge_indices: number[];
  road_width_m: number;
  road_name: string | null;
  width_source: "bma_register" | "user";
}

export interface SamplePlot {
  id: string;
  name: string;
  description: string;
  /** Exterior ring, [lon, lat], not closed. Edge 0 is the road frontage. */
  ring: Ring;
  frontage: SampleFrontage;
}

/**
 * Demonstration plots near MRT Yellow Line "Lat Phrao 71" (zone ย.4), on
 * registered public roads. Copied from docs/sample-plots.json, which the
 * backend team maintains; keep the two in step.
 */
export const SAMPLE_PLOTS: SamplePlot[] = [
  {
    "id": "soi-quad",
    "name": "Infill plot on a 5 m soi",
    "description": "Irregular four-sided plot of about 0.7 rai on Soi Lat Phrao 63 Yaek 14, a 5 m soi more than 500 m from any station. The narrow road caps a condominium at 2,000 m².",
    "ring": [
      [
        100.6031812,
        13.7927254
      ],
      [
        100.6034475,
        13.7926945
      ],
      [
        100.6035165,
        13.7930323
      ],
      [
        100.6032546,
        13.7930992
      ]
    ],
    "frontage": {
      "edge_indices": [
        0
      ],
      "road_width_m": 5.0,
      "road_name": "ซอยลาดพร้าว 63 แยก 14",
      "width_source": "bma_register"
    }
  },
  {
    "id": "road-l",
    "name": "L-shaped plot on a 10 m road",
    "description": "L-shaped plot of about 1.3 rai on Lat Phrao 80 Road, 10 m right-of-way: wide enough to lift the condominium cap to 10,000 m² and allow a high-rise.",
    "ring": [
      [
        100.6050614,
        13.7877905
      ],
      [
        100.6050883,
        13.7882055
      ],
      [
        100.6048483,
        13.7882203
      ],
      [
        100.6048367,
        13.7880399
      ],
      [
        100.6045413,
        13.7880582
      ],
      [
        100.6045261,
        13.7878236
      ]
    ],
    "frontage": {
      "edge_indices": [
        0
      ],
      "road_width_m": 10.0,
      "road_name": "ถนนลาดพร้าว 80",
      "width_source": "bma_register"
    }
  },
  {
    "id": "wide-road",
    "name": "Large plot on a 19 m road",
    "description": "Five-sided plot of about 2.4 rai on Soi Lat Phrao 71 (Nak Niwat), 19 m right-of-way, about 320 m from MRT Lat Phrao 71.",
    "ring": [
      [
        100.6084376,
        13.7905
      ],
      [
        100.6083359,
        13.7898752
      ],
      [
        100.6088051,
        13.7897657
      ],
      [
        100.6089395,
        13.7900742
      ],
      [
        100.6088884,
        13.7903934
      ]
    ],
    "frontage": {
      "edge_indices": [
        0
      ],
      "road_width_m": 19.0,
      "road_name": "ซอยลาดพร้าว 71",
      "width_source": "bma_register"
    }
  }
];
