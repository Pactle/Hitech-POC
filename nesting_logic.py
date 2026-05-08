import math
import re
from collections import defaultdict


TRAILER_CAPACITY_12M = {
    63: 900,
    75: 800,
    90: 700,
    110: 500,
    125: 330,
    140: 280,
    160: 200,
    180: 150,
    200: 130,
    225: 100,
    250: 81,
    280: 64,
    315: 48,
    355: 40,
    400: 35,
    450: 18,
    500: 20,
    560: 16,
    630: 12,
    710: 9,
    800: 9,
    900: 6,
    1000: 5,
    1200: 4,
}

TRUCK_CAPACITY_6M = {
    20: 60,
    25: 60,
    40: 16,
    50: 16,
    63: 1200,
    75: 1000,
    90: 700,
    110: 500,
    125: 380,
    140: 315,
    160: 230,
    180: 160,
    200: 135,
    225: 115,
    250: 85,
    280: 75,
    315: 45,
    355: 35,
    400: 25,
    450: 18,
    500: 16,
    560: 16,
    630: 12,
    710: 9,
    800: 5,
    900: 5,
    1000: 4,
    1200: 2,
}

TRANSPORT_MODES = {
    "trailer": {
        "label": "Trailer",
        "pipe_length_mtr": 12,
        "capacity": TRAILER_CAPACITY_12M,
    },
    "truck": {
        "label": "Truck",
        "pipe_length_mtr": 6,
        "capacity": TRUCK_CAPACITY_6M,
    },
}

PN_TO_NESTING = {
    "PN4": "1_down",
    "PN6": "1_down",
    "PN8": "1_down",
    "PN10": "1_down",
    "PN12.5": "2_down",
    "PN16": "2_down",
    "PN20": "2_down",
}

ONE_DOWN_CHAINS = [
    [1200, 900, 710, 560, 450, 355, 280, 225, 180, 140, 110],
    [1000, 800, 630, 500, 400, 315, 250, 200, 160, 125, 90],
]

TWO_DOWN_CHAINS = [
    [1200, 800, 560, 400, 280, 200, 140, 90],
    [1000, 710, 500, 355, 250, 180, 125],
    [900, 630, 450, 315, 225, 160, 110],
]

PN_MAX_DN = {
    "PN4": 1200,
    "PN6": 1200,
    "PN8": 1200,
    "PN10": 1200,
    "PN12.5": 1200,
    "PN16": 1000,
    "PN20": 900,
}

SAMPLE_ORDERS = [
    {"description": "PE100 PN6 DN90", "pn": "6", "uom": "Rmt", "quantity_mtr": 13834},
    {"description": "PE100 PN6 DN110", "pn": "6", "uom": "Rmt", "quantity_mtr": 68888},
    {"description": "PE100 PN6 DN125", "pn": "6", "uom": "Rmt", "quantity_mtr": 15530},
    {"description": "PE100 PN6 DN140", "pn": "6", "uom": "Rmt", "quantity_mtr": 24955},
    {"description": "PE100 PN6 DN160", "pn": "6", "uom": "Rmt", "quantity_mtr": 18292},
    {"description": "PE100 PN6 DN180", "pn": "6", "uom": "Rmt", "quantity_mtr": 15816},
    {"description": "PE100 PN6 DN200", "pn": "6", "uom": "Rmt", "quantity_mtr": 8719},
    {"description": "PE100 PN6 DN225", "pn": "6", "uom": "Rmt", "quantity_mtr": 10631},
    {"description": "PE100 PN6 DN250", "pn": "6", "uom": "Rmt", "quantity_mtr": 9983},
    {"description": "PE100 PN6 DN280", "pn": "6", "uom": "Rmt", "quantity_mtr": 10231},
    {"description": "PE100 PN6 DN315", "pn": "6", "uom": "Rmt", "quantity_mtr": 5816},
    {"description": "PE100 PN6 DN355", "pn": "6", "uom": "Rmt", "quantity_mtr": 7987},
    {"description": "PE100 PN6 DN400", "pn": "6", "uom": "Rmt", "quantity_mtr": 13712},
    {"description": "PE100 PN6 DN450", "pn": "6", "uom": "Rmt", "quantity_mtr": 7137},
    {"description": "PE100 PN6 DN500", "pn": "6", "uom": "Rmt", "quantity_mtr": 4057},
    {"description": "PE100 PN6 DN560", "pn": "6", "uom": "Rmt", "quantity_mtr": 525},
    {"description": "PE100 PN6 DN630", "pn": "6", "uom": "Rmt", "quantity_mtr": 1158},
    {"description": "PE100 PN6 DN710", "pn": "6", "uom": "Rmt", "quantity_mtr": 1578},
    {"description": "PE100 PN6 DN800", "pn": "6", "uom": "Rmt", "quantity_mtr": 834},
    {"description": "PE100 PN6 DN900", "pn": "6", "uom": "Rmt", "quantity_mtr": 2242},
    {"description": "PE100 PN6 DN1000", "pn": "6", "uom": "Rmt", "quantity_mtr": 1943},
]


def normalize_pn(raw_pn):
    pn = str(raw_pn).strip().upper().replace(" ", "")
    if pn.startswith("PN"):
        raw_number = pn[2:]
    else:
        raw_number = pn

    number = float(raw_number)
    if number.is_integer():
        return f"PN{int(number)}"
    return f"PN{number:g}"


def get_transport_mode(mode):
    key = str(mode or "trailer").strip().lower()
    if key not in TRANSPORT_MODES:
        raise ValueError("transport_mode must be trailer or truck")
    return TRANSPORT_MODES[key]


def parse_order(row, transport_mode="trailer"):
    quantity_mtr = float(row["quantity_mtr"])
    capacity = get_transport_mode(transport_mode)["capacity"]

    if "description" in row and str(row["description"]).strip():
        match = re.search(
            r"PN\s*(12\.5|\d+(?:\.\d+)?)\s+DN\s*(\d+)",
            row["description"],
            re.IGNORECASE,
        )

        if not match:
            raise ValueError(f"Bad description: {row['description']}")

        pn = normalize_pn(match.group(1))
        dn = int(match.group(2))
    else:
        pn = normalize_pn(row["pn"])
        dn = int(row["dn"])

    if quantity_mtr < 0:
        raise ValueError(f"Quantity cannot be negative for {pn} DN{dn}")

    if pn not in PN_TO_NESTING:
        raise ValueError(f"Unsupported PN: {pn}")

    if dn not in capacity:
        raise ValueError(f"Trailer capacity missing for DN{dn}")

    if dn > PN_MAX_DN[pn]:
        raise ValueError(f"DN{dn} is not allowed for {pn} as per nesting chart")

    return pn, dn, quantity_mtr


def meters_to_pipe_pieces(quantity_mtr, pipe_length_mtr, rounding="ceil"):
    exact = quantity_mtr / pipe_length_mtr

    if rounding == "ceil":
        return math.ceil(exact)

    if rounding == "nearest":
        return int(math.floor(exact + 0.5))

    if rounding == "exact_fraction":
        return exact

    raise ValueError("rounding must be ceil, nearest, or exact_fraction")


def get_chains_for_pn(pn):
    nesting = PN_TO_NESTING[pn]
    chains = ONE_DOWN_CHAINS if nesting == "1_down" else TWO_DOWN_CHAINS
    max_dn = PN_MAX_DN[pn]
    return [[dn for dn in chain if dn <= max_dn] for chain in chains]


def calculate_loads(orders, rounding="ceil", transport_mode="trailer"):
    mode = get_transport_mode(transport_mode)
    capacity_by_dn = mode["capacity"]
    pipe_length_mtr = mode["pipe_length_mtr"]
    grouped_qty = defaultdict(float)

    for row in orders:
        pn, dn, quantity_mtr = parse_order(row, transport_mode)
        pipe_pieces = meters_to_pipe_pieces(quantity_mtr, pipe_length_mtr, rounding)
        grouped_qty[(pn, dn)] += pipe_pieces

    audit_rows = []
    total_load_fraction = 0
    all_pns = sorted(set(pn for pn, _dn in grouped_qty.keys()))

    for pn in all_pns:
        chains = get_chains_for_pn(pn)
        assigned_dns = set()

        for chain_index, chain in enumerate(chains, start=1):
            previous_qty = 0

            for dn in chain:
                assigned_dns.add(dn)
                qty = grouped_qty.get((pn, dn), 0)

                if qty <= 0 and previous_qty <= 0:
                    continue

                nested_qty = min(qty, previous_qty)
                outer_qty = qty - nested_qty
                capacity = capacity_by_dn[dn]
                load_fraction = outer_qty / capacity if outer_qty > 0 else 0

                total_load_fraction += load_fraction
                audit_rows.append(
                    {
                        "pn": pn,
                        "nesting": PN_TO_NESTING[pn],
                        "chain": chain_index,
                        "dn": dn,
                        "input_pipe_pieces": qty,
                        "pipe_length_mtr": pipe_length_mtr,
                        "nested_inside_bigger": nested_qty,
                        "outer_pipes_needing_load": outer_qty,
                        "load_capacity": capacity,
                        "load_fraction": load_fraction,
                    }
                )

                previous_qty = qty

        input_dns_for_pn = set(dn for p, dn in grouped_qty.keys() if p == pn)
        standalone_dns = input_dns_for_pn - assigned_dns

        for dn in sorted(standalone_dns, reverse=True):
            qty = grouped_qty[(pn, dn)]
            capacity = capacity_by_dn[dn]
            load_fraction = qty / capacity
            total_load_fraction += load_fraction

            audit_rows.append(
                {
                    "pn": pn,
                    "nesting": "standalone",
                    "chain": "-",
                    "dn": dn,
                    "input_pipe_pieces": qty,
                    "pipe_length_mtr": pipe_length_mtr,
                    "nested_inside_bigger": 0,
                    "outer_pipes_needing_load": qty,
                    "load_capacity": capacity,
                    "load_fraction": load_fraction,
                }
            )

    return {
        "transport_mode": transport_mode,
        "pipe_length_mtr": pipe_length_mtr,
        "total_loads": math.ceil(total_load_fraction),
        "raw_load_fraction": total_load_fraction,
        "audit_rows": audit_rows,
        "grouped_quantities": [
            {
                "pn": pn,
                "dn": dn,
                "pipe_pieces": qty,
                "pipe_length_mtr": pipe_length_mtr,
                "capacity": capacity_by_dn[dn],
            }
            for (pn, dn), qty in sorted(grouped_qty.items())
        ],
    }


def calculate_trailers(orders, rounding="ceil"):
    result = calculate_loads(orders, rounding=rounding, transport_mode="trailer")
    return {
        **result,
        "total_trailers": result["total_loads"],
        "raw_trailer_fraction": result["raw_load_fraction"],
    }


def get_config():
    return {
        "transport_modes": TRANSPORT_MODES,
        "pipe_length_mtr": 12,
        "trailer_capacity_12m": TRAILER_CAPACITY_12M,
        "truck_capacity_6m": TRUCK_CAPACITY_6M,
        "pn_to_nesting": PN_TO_NESTING,
        "one_down_chains": ONE_DOWN_CHAINS,
        "two_down_chains": TWO_DOWN_CHAINS,
        "pn_max_dn": PN_MAX_DN,
        "sample_orders": SAMPLE_ORDERS,
    }
