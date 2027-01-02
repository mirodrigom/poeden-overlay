import { ItemCategory, ParsedItem, ItemRarity } from "@/parser";
import {
  ItemFilters,
  StatFilter,
  INTERNAL_TRADE_IDS,
  InternalTradeId,
  ItemIsElementalModifier,
  FilterTag,
} from "../filters/interfaces";
import { setProperty as propSet } from "dot-prop";
import { pseudoStatByRef, resolveFirstStatRef } from "@/assets/data";
import { ModifierType } from "@/parser/modifiers";
import { areaLevelByAscendancyPoints } from "../filters/create-item-filters";

export const CATEGORY_TO_TRADE_ID = new Map([
  [ItemCategory.Map, "map"],
  [ItemCategory.AbyssJewel, "jewel.abyss"],
  [ItemCategory.Amulet, "accessory.amulet"],
  [ItemCategory.Belt, "accessory.belt"],
  [ItemCategory.BodyArmour, "armour.chest"],
  [ItemCategory.Boots, "armour.boots"],
  [ItemCategory.Bow, "weapon.bow"],
  [ItemCategory.Claw, "weapon.claw"],
  [ItemCategory.Dagger, "weapon.dagger"],
  [ItemCategory.FishingRod, "weapon.rod"],
  [ItemCategory.Flask, "flask"],
  [ItemCategory.Gloves, "armour.gloves"],
  [ItemCategory.Helmet, "armour.helmet"],
  [ItemCategory.Jewel, "jewel"],
  [ItemCategory.OneHandedAxe, "weapon.oneaxe"],
  [ItemCategory.OneHandedMace, "weapon.onemace"],
  [ItemCategory.OneHandedSword, "weapon.onesword"],
  [ItemCategory.Quiver, "armour.quiver"],
  [ItemCategory.Ring, "accessory.ring"],
  [ItemCategory.RuneDagger, "weapon.runedagger"],
  [ItemCategory.Sceptre, "weapon.sceptre"],
  [ItemCategory.TowerShield, "armour.towershield"],
  [ItemCategory.Targe, "armour.targe"],
  [ItemCategory.CrestShield, "armour.crestshield"],
  [ItemCategory.Staff, "weapon.staff"],
  [ItemCategory.Trap, "weapon.trap"],
  [ItemCategory.TwoHandedAxe, "weapon.twoaxe"],
  [ItemCategory.TwoHandedMace, "weapon.twomace"],
  [ItemCategory.TwoHandedSword, "weapon.twosword"],
  [ItemCategory.Wand, "weapon.wand"],
  [ItemCategory.Warstaff, "weapon.warstaff"],
  [ItemCategory.ClusterJewel, "jewel.cluster"],
  [ItemCategory.HeistBlueprint, "heistmission.blueprint"],
  [ItemCategory.HeistContract, "heistmission.contract"],
  [ItemCategory.HeistTool, "heistequipment.heisttool"],
  [ItemCategory.HeistBrooch, "heistequipment.heistreward"],
  [ItemCategory.HeistGear, "heistequipment.heistweapon"],
  [ItemCategory.HeistCloak, "heistequipment.heistutility"],
  [ItemCategory.Trinket, "accessory.trinket"],
  [ItemCategory.SanctumRelic, "sanctum.relic"],
  [ItemCategory.Tincture, "tincture"],
  [ItemCategory.Charm, "flask.charm"],
  [ItemCategory.Crossbow, "weapon.crossbow"],
  [ItemCategory.SkillGem, "gem.activegem"],
  [ItemCategory.SupportGem, "gem.supportgem"],
  [ItemCategory.MetaGem, "gem.metagem"],
  [ItemCategory.Focus, "armour.focus"],
  [ItemCategory.Spear, "weapon.spear"],
  [ItemCategory.Flail, "weapon.flail"],
  [ItemCategory.Buckler, "armour.buckler"],
  [ItemCategory.Tablet, "map.tablet"],
  [ItemCategory.MapFragment, "map.fragment"],
  [ItemCategory.Talisman, "weapon.talisman"],
  [ItemCategory.Waystone, "map.waystone"],
]);

const TOTAL_MODS_TEXT = {
  EMPTY_MODIFIERS: [
    "# Empty Modifiers",
    "# Empty Prefix Modifiers",
    "# Empty Suffix Modifiers",
  ],
  TOTAL_MODIFIERS: ["# Modifiers", "# Prefix Modifiers", "# Suffix Modifiers"],
};

// const INFLUENCE_PSEUDO_TEXT = {
//   [ItemInfluence.Shaper]: 'Has Shaper Influence',
//   [ItemInfluence.Crusader]: 'Has Crusader Influence',
//   [ItemInfluence.Hunter]: 'Has Hunter Influence',
//   [ItemInfluence.Elder]: 'Has Elder Influence',
//   [ItemInfluence.Redeemer]: 'Has Redeemer Influence',
//   [ItemInfluence.Warlord]: 'Has Warlord Influence'
// }

interface FilterBoolean {
  option?: "true" | "false";
}
interface FilterRange {
  min?: number;
  max?: number;
}

interface TradeStatFilterGroup {
  type: "and" | "if" | "count" | "not";
  value?: FilterRange;
  filters: Array<{
    id: string;
    value?: {
      min?: number;
      max?: number;
      option?: number | string;
    };
    disabled?: boolean;
  }>;
  disabled?: boolean;
}

interface TradeRequest {
  query: {
    status: { option: "available" | "securable" | "online" | "any" };
    name?: string | { discriminator: string; option: string };
    type?: string | { discriminator: string; option: string };
    stats: TradeStatFilterGroup[];
    filters: {
      type_filters?: {
        filters: {
          rarity?: {
            option?: "nonunique" | "uniquefoil";
          };
          category?: {
            option?: string;
          };
          ilvl?: FilterRange;
          quality?: FilterRange;
        };
      };
      equipment_filters?: {
        filters: {
          // Attacks per Second
          aps?: FilterRange;
          // Armor Rating
          ar?: FilterRange;
          // Block
          block?: FilterRange;
          // Critical Strike Chance
          crit?: FilterRange;
          // Damage (not used)
          // damage?: FilterRange
          // Damage per Second
          dps?: FilterRange;
          // Elemental Damage per Second
          edps?: FilterRange;
          // Energy Shield
          es?: FilterRange;
          // Evasion Rating
          ev?: FilterRange;
          // Physical Damage per Second
          pdps?: FilterRange;
          // Augment Slots (still called rune on trade site)
          rune_sockets?: FilterRange;
          // Spirit
          spirit?: FilterRange;
          // reload time
          reload_time?: FilterRange;
        };
      };
      req_filters?: {
        filters: {
          dex?: FilterRange;
          int?: FilterRange;
          lvl?: FilterRange;
          str?: FilterRange;
        };
      };
      map_filters?: {
        filters: {
          map_tier?: FilterRange;
          map_revives?: FilterRange;
          map_packsize?: FilterRange;
          map_magic_monsters?: FilterRange;
          map_rare_monsters?: FilterRange;
          map_bonus?: FilterRange;
          map_iir?: FilterRange;
          ultimatum_hint?: {
            option?: "Victorious" | "Cowardly" | "Deadly";
          };
        };
      };
      misc_filters?: {
        filters: {
          alternate_art?: FilterBoolean;
          area_level?: FilterRange;
          corrupted?: FilterBoolean;
          gem_level?: FilterRange;
          gem_sockets?: FilterRange;
          identified?: FilterBoolean;
          mirrored?: FilterBoolean;
          sanctified?: FilterBoolean;
          sanctum_gold?: FilterRange;
          unidentified_tier?: FilterRange;
          veiled?: FilterBoolean;
          fractured_item?: FilterBoolean;
        };
      };
      trade_filters?: {
        filters: {
          collapse?: FilterBoolean;
          indexed?: { option?: string };
          price?: FilterRange | { option?: string };
        };
      };
    };
  };
  sort: {
    price: "asc";
  };
}

export function createTradeRequest(
  filters: ItemFilters,
  stats: StatFilter[],
  item: ParsedItem,
) {
  if (filters.trade.listingType === "onlineleague") {
    console.error(
      "onlineleague is not supported for trade, you shouldn't ever see this",
    );
    filters.trade.listingType = "securable";
  }

  const body: TradeRequest = {
    query: {
      status: {
        option: filters.trade.listingType,
      },
      stats: [{ type: "and", filters: [] }],
      filters: {},
    },
    sort: {
      price: "asc",
    },
  };
  const { query } = body;

  if (filters.trade.currency) {
    propSet(
      query.filters,
      "trade_filters.filters.price.option",
      filters.trade.currency,
    );
  }

  if (filters.trade.collapseListings === "api") {
    propSet(
      query.filters,
      "trade_filters.filters.collapse.option",
      String(true),
    );
  }

  if (filters.trade.listed) {
    propSet(
      query.filters,
      "trade_filters.filters.indexed.option",
      filters.trade.listed,
    );
  }

  // Search by category not base type?
  const activeSearch =
    filters.searchRelaxed && !filters.searchRelaxed.disabled
      ? filters.searchRelaxed
      : filters.searchExact;

  if (activeSearch.nameTrade) {
    query.name = nameToQuery(activeSearch.nameTrade, filters);
  } else if (activeSearch.name) {
    query.name = nameToQuery(activeSearch.name, filters);
  }

  if (activeSearch.baseTypeTrade) {
    query.type = nameToQuery(activeSearch.baseTypeTrade, filters);
  } else if (activeSearch.baseType) {
    query.type = nameToQuery(activeSearch.baseType, filters);
  }

  // TYPE FILTERS
  if (activeSearch.category) {
    const id = CATEGORY_TO_TRADE_ID.get(activeSearch.category);
    if (id) {
      propSet(query.filters, "type_filters.filters.category.option", id);
    } else {
      throw new Error(`Invalid category: ${activeSearch.category}`);
    }
  }

  if (filters.foil && !filters.foil.disabled) {
    propSet(query.filters, "type_filters.filters.rarity.option", "uniquefoil");
  } else if (filters.rarity) {
    propSet(
      query.filters,
      "type_filters.filters.rarity.option",
      filters.rarity.disabled ? "nonunique" : filters.rarity.value,
    );
  }

  if (filters.itemLevel && !filters.itemLevel.disabled) {
    propSet(
      query.filters,
      "type_filters.filters.ilvl.min",
      filters.itemLevel.value,
    );
    if (filters.itemLevel.max) {
      propSet(
        query.filters,
        "type_filters.filters.ilvl.max",
        filters.itemLevel.max,
      );
    }
  }

  if (
    filters.requires &&
    filters.requires.level &&
    !filters.requires.level.disabled
  ) {
    propSet(
      query.filters,
      "req_filters.filters.lvl.max",
      filters.requires.level.value,
    );
  }

  if (filters.quality && !filters.quality.disabled) {
    propSet(
      query.filters,
      "type_filters.filters.quality.min",
      filters.quality.value,
    );
  }

  // EQUIPMENT FILTERS

  if (filters.augmentSockets && !filters.augmentSockets.disabled) {
    propSet(
      query.filters,
      "equipment_filters.filters.rune_sockets.min",
      filters.augmentSockets.value,
    );
  }

  // REQ FILTERS

  // MAP (WAYSTONE) FILTERS

  if (filters.mapTier && !filters.mapTier.disabled) {
    propSet(
      query.filters,
      "map_filters.filters.map_tier.min",
      filters.mapTier.value,
    );
    propSet(
      query.filters,
      "map_filters.filters.map_tier.max",
      filters.mapTier.value,
    );
  }

  if (filters.ultimatumHint && !filters.ultimatumHint.disabled) {
    propSet(
      query.filters,
      "map_filters.filters.ultimatum_hint.option",
      filters.ultimatumHint.value,
    );
  }

  // MISC FILTERS
  if (filters.gemLevel && !filters.gemLevel.disabled) {
    propSet(
      query.filters,
      "misc_filters.filters.gem_level.min",
      filters.gemLevel.value,
    );
    if (filters.gemLevel.max) {
      propSet(
        query.filters,
        "misc_filters.filters.gem_level.max",
        filters.gemLevel.max,
      );
    }
  }

  if (filters.socketNumber && !filters.socketNumber.disabled) {
    propSet(
      query.filters,
      "misc_filters.filters.gem_sockets.min",
      filters.socketNumber.value,
    );
  }

  if (filters.areaLevel && !filters.areaLevel.disabled) {
    if (filters.awardedAscendancyPoints) {
      // set max, lower has higher value, so exclude worse(higher area level) items
      propSet(
        query.filters,
        "misc_filters.filters.area_level.max",
        filters.areaLevel.value,
      );
    } else {
      propSet(
        query.filters,
        "misc_filters.filters.area_level.min",
        filters.areaLevel.value,
      );
    }
  }

  if (
    filters.awardedAscendancyPoints &&
    !filters.awardedAscendancyPoints.disabled
  ) {
    propSet(
      query.filters,
      "misc_filters.filters.area_level.min",
      areaLevelByAscendancyPoints(
        item.info.refName,
        filters.awardedAscendancyPoints.value,
      ),
    );
  }

  if (filters.unidentified && !filters.unidentified.disabled) {
    propSet(
      query.filters,
      "misc_filters.filters.identified.option",
      String(false),
    );
  }

  if (filters.unidentifiedTier && !filters.unidentifiedTier.disabled) {
    propSet(
      query.filters,
      "misc_filters.filters.unidentified_tier.min",
      filters.unidentifiedTier.value,
    );
  }

  if (
    (filters.corrupted?.value === false || filters.corrupted?.exact) &&
    filters.corrupted &&
    (!filters.sanctified || (filters.sanctified && filters.sanctified.disabled))
  ) {
    propSet(
      query.filters,
      "misc_filters.filters.corrupted.option",
      String(filters.corrupted.value),
    );
  }
  if (
    filters.corrupted?.value === true &&
    filters.corrupted.twice === false &&
    filters.corrupted &&
    (!filters.sanctified || (filters.sanctified && filters.sanctified.disabled))
  ) {
    propSet(
      query.filters,
      "misc_filters.filters.twice_corrupted.option",
      String(filters.corrupted.twice),
    );
  }

  if (filters.fractured?.value === false) {
    propSet(
      query.filters,
      "misc_filters.filters.fractured_item.option",
      String(false),
    );
  }

  if (filters.mirrored) {
    if (filters.mirrored.disabled) {
      propSet(
        query.filters,
        "misc_filters.filters.mirrored.option",
        String(false),
      );
    }
  } else if (
    item.rarity === ItemRarity.Normal ||
    item.rarity === ItemRarity.Magic ||
    item.rarity === ItemRarity.Rare
  ) {
    propSet(
      query.filters,
      "misc_filters.filters.mirrored.option",
      String(false),
    );
  }

  if (
    filters.sanctified ||
    (filters.corrupted?.value === true && !filters.corrupted?.exact)
  ) {
    if (filters.sanctified?.disabled) {
      propSet(
        query.filters,
        "misc_filters.filters.sanctified.option",
        String(false),
      );
    }
  } else if (
    item.rarity === ItemRarity.Normal ||
    item.rarity === ItemRarity.Magic ||
    item.rarity === ItemRarity.Rare
  ) {
    propSet(
      query.filters,
      "misc_filters.filters.sanctified.option",
      String(false),
    );
  }

  // TRADE FILTERS

  // BREAK ==============================================================================================================================================================================================================================================================================================================================================================================================================================================================================================================================================================

  // Meta internal stuff, crafting as empty and setting dps/pdps/edps
  for (const stat of stats) {
    if (stat.tradeId[0] === "item.has_empty_modifier") {
      const TARGET_ID = {
        EMPTY_MODIFIERS: pseudoStatByRef(
          TOTAL_MODS_TEXT.EMPTY_MODIFIERS[stat.option!.value],
        )!.trade.ids[ModifierType.Pseudo][0],
      };
      const emptyRoll = stat.roll!;
      query.stats.push({
        type: "count",
        value: { min: 1, max: 1 },
        disabled: stat.disabled,
        filters: [
          {
            id: TARGET_ID.EMPTY_MODIFIERS,
            value: { ...getMinMax(emptyRoll) },
            disabled: stat.disabled,
          },
        ],
      });
    } else if (
      // https://github.com/SnosMe/awakened-poe-trade/issues/758
      item.category === ItemCategory.Flask &&
      stat.statRef === "#% increased Charge Recovery" &&
      !stats.some((s) => s.statRef === "#% increased effect")
    ) {
      const reducedEffectId = resolveFirstStatRef("#% increased effect")!.trade
        .ids[ModifierType.Explicit][0];
      query.stats.push({
        type: "not",
        disabled: stat.disabled,
        filters: [{ id: reducedEffectId, disabled: stat.disabled }],
      });
    }

    if (stat.disabled) continue;

    function applyElementalDamageLogicalFilter() {
      if (stat.tradeId[0] !== "item.elemental_dps") {
        console.error("Elemental damage filter applied to non-elemental dps");
        return;
      }
      const mapIds = (ids: { [type: string]: string[] }) =>
        Object.values(ids)
          .flat()
          .map((id) => ({ id }));
      const fireIds = mapIds(
        resolveFirstStatRef("Adds # to # Fire Damage")!.trade.ids,
      );
      const coldIds = mapIds(
        resolveFirstStatRef("Adds # to # Cold Damage")!.trade.ids,
      );
      const lightningIds = mapIds(
        resolveFirstStatRef("Adds # to # Lightning Damage")!.trade.ids,
      );

      const selectedType = stat.option!.value as ItemIsElementalModifier;
      const notGroup: Array<{ id: string }> = [];
      switch (selectedType) {
        case ItemIsElementalModifier.Any:
          break;
        case ItemIsElementalModifier.Fire:
          notGroup.push(...coldIds);
          notGroup.push(...lightningIds);
          break;
        case ItemIsElementalModifier.Cold:
          notGroup.push(...fireIds);
          notGroup.push(...lightningIds);
          break;
        case ItemIsElementalModifier.Lightning:
          notGroup.push(...fireIds);
          notGroup.push(...coldIds);
          break;
      }
      if (notGroup.length) {
        query.stats.push({
          type: "not",
          filters: notGroup,
        });
      }
    }

    const input = stat.roll!;
    switch (stat.tradeId[0] as InternalTradeId) {
      // case 'item.base_percentile':
      //   propSet(
      //     query.filters,
      //     'equipment_filters.filters.base_defence_percentile.min',
      //     typeof input.min === 'number' ? input.min : undefined
      //   )
      //   propSet(
      //     query.filters,
      //     'equipment_filters.filters.base_defence_percentile.max',
      //     typeof input.max === 'number' ? input.max : undefined
      //   )
      //   break
      case "item.armour":
        propSet(
          query.filters,
          "equipment_filters.filters.ar.min",
          typeof input.min === "number" ? input.min : undefined,
        );
        propSet(
          query.filters,
          "equipment_filters.filters.ar.max",
          typeof input.max === "number" ? input.max : undefined,
        );
        break;
      case "item.evasion_rating":
        propSet(
          query.filters,
          "equipment_filters.filters.ev.min",
          typeof input.min === "number" ? input.min : undefined,
        );
        propSet(
          query.filters,
          "equipment_filters.filters.ev.max",
          typeof input.max === "number" ? input.max : undefined,
        );
        break;
      case "item.energy_shield":
        propSet(
          query.filters,
          "equipment_filters.filters.es.min",
          typeof input.min === "number" ? input.min : undefined,
        );
        propSet(
          query.filters,
          "equipment_filters.filters.es.max",
          typeof input.max === "number" ? input.max : undefined,
        );
        break;
      case "item.runic_ward":
        propSet(
          query.filters,
          "equipment_filters.filters.ward.min",
          typeof input.min === "number" ? input.min : undefined,
        );
        propSet(
          query.filters,
          "equipment_filters.filters.ward.max",
          typeof input.max === "number" ? input.max : undefined,
        );
        break;
      case "item.block":
        propSet(
          query.filters,
          "equipment_filters.filters.block.min",
          typeof input.min === "number" ? input.min : undefined,
        );
        propSet(
          query.filters,
          "equipment_filters.filters.block.max",
          typeof input.max === "number" ? input.max : undefined,
        );
        break;
      case "item.total_dps":
        propSet(
          query.filters,
          "equipment_filters.filters.dps.min",
          typeof input.min === "number" ? input.min : undefined,
        );
        propSet(
          query.filters,
          "equipment_filters.filters.dps.max",
          typeof input.max === "number" ? input.max : undefined,
        );
        break;
      case "item.physical_dps":
        propSet(
          query.filters,
          "equipment_filters.filters.pdps.min",
          typeof input.min === "number" ? input.min : undefined,
        );
        propSet(
          query.filters,
          "equipment_filters.filters.pdps.max",
          typeof input.max === "number" ? input.max : undefined,
        );
        break;
      case "item.elemental_dps":
        propSet(
          query.filters,
          "equipment_filters.filters.edps.min",
          typeof input.min === "number" ? input.min : undefined,
        );
        propSet(
          query.filters,
          "equipment_filters.filters.edps.max",
          typeof input.max === "number" ? input.max : undefined,
        );
        applyElementalDamageLogicalFilter();
        break;
      case "item.crit":
        propSet(
          query.filters,
          "equipment_filters.filters.crit.min",
          typeof input.min === "number" ? input.min : undefined,
        );
        propSet(
          query.filters,
          "equipment_filters.filters.crit.max",
          typeof input.max === "number" ? input.max : undefined,
        );
        break;
      case "item.aps":
        propSet(
          query.filters,
          "equipment_filters.filters.aps.min",
          typeof input.min === "number" ? input.min : undefined,
        );
        propSet(
          query.filters,
          "equipment_filters.filters.aps.max",
          typeof input.max === "number" ? input.max : undefined,
        );
        break;
      case "item.spirit":
        propSet(
          query.filters,
          "equipment_filters.filters.spirit.min",
          typeof input.min === "number" ? input.min : undefined,
        );
        propSet(
          query.filters,
          "equipment_filters.filters.spirit.max",
          typeof input.max === "number" ? input.max : undefined,
        );
        break;
      case "item.reload_time":
        propSet(
          query.filters,
          "equipment_filters.filters.reload_time.min",
          typeof input.min === "number" ? input.min : undefined,
        );
        propSet(
          query.filters,
          "equipment_filters.filters.reload_time.max",
          typeof input.max === "number" ? input.max : undefined,
        );
        break;
      case "item.rarity_magic":
        propSet(query.filters, "type_filters.filters.rarity.option", "magic");
        break;

      // FIXME: should also 100% include *.max here
      case "item.map_revives":
        propSet(
          query.filters,
          "map_filters.filters.map_revives.min",
          typeof input.min === "number" ? input.min : undefined,
        );
        break;
      case "item.map_pack_size":
        propSet(
          query.filters,
          "map_filters.filters.map_packsize.min",
          typeof input.min === "number" ? input.min : undefined,
        );
        break;
      case "item.map_magic_monsters":
        propSet(
          query.filters,
          "map_filters.filters.map_magic_monsters.min",
          typeof input.min === "number" ? input.min : undefined,
        );
        break;
      case "item.map_rare_monsters":
        propSet(
          query.filters,
          "map_filters.filters.map_rare_monsters.min",
          typeof input.min === "number" ? input.min : undefined,
        );
        break;
      case "item.map_drop_chance":
        propSet(
          query.filters,
          "map_filters.filters.map_bonus.min",
          typeof input.min === "number" ? input.min : undefined,
        );
        break;
      case "item.map_item_rarity":
        propSet(
          query.filters,
          "map_filters.filters.map_iir.min",
          typeof input.min === "number" ? input.min : undefined,
        );
        break;
      case "item.map_gold":
        propSet(
          query.filters,
          "map_filters.filters.map_gold.min",
          typeof input.min === "number" ? input.min : undefined,
        );
        break;
      case "item.duplicates":
        {
          if (item.info.refName !== "Mageblood") {
            throw new Error("Duplicates filter applied to non-mageblood");
          }
          // make a NOT and put all legacies in there
          // then disable ones found on this item
          const bmFilter = buildMageBloodNotFilter(
            stat,
            stats.filter((s) => s.statRef.startsWith("Legacy of")),
            query.stats[0],
          );
          if (bmFilter) {
            query.stats.push(bmFilter);
          }
        }
        break;
    }
  }

  stats = stats.filter((stat) => !INTERNAL_TRADE_IDS.includes(stat.tradeId[0]));

  // if (filters.influences) {
  //   for (const influence of filters.influences) {
  //     stats.push({
  //       disabled: influence.disabled,
  //       statRef: undefined!,
  //       text: undefined!,
  //       tag: undefined!,
  //       sources: undefined!,
  //       tradeId: STAT_BY_REF(INFLUENCE_PSEUDO_TEXT[influence.value])!.trade.ids[
  //         ModifierType.Pseudo
  //       ]
  //     })
  //   }
  // }

  const qAnd = query.stats[0];
  let qNot: TradeStatFilterGroup | null = null;
  for (const stat of stats) {
    if (stat.not) {
      if (!qNot) {
        qNot = {
          type: "not",
          disabled: false,
          filters: [],
        };
        query.stats.push(qNot);
      }
      qNot.filters.push(tradeIdToQuery(stat.tradeId[0], stat));
      continue;
    }

    if (stat.statRef === "Only affects Passives in # Ring") {
      const metaSource = stat.roll!;
      const metamorphosisCount = metaSource.bounds!.max;
      const metamorphosisCurrent = metaSource.min as number;
      const builtTradeFilter = Array.from(
        { length: metamorphosisCount },
        (_, index) => ({
          id: `${stat.tradeId[0]}|${index + 1}`,
          disabled: index + 1 !== metamorphosisCurrent,
        }),
      );
      query.stats.push({
        type: "count",
        value: { min: 1 },
        disabled: stat.disabled,
        filters: builtTradeFilter,
      });
      continue;
    }

    if (stat.tradeId.length === 1) {
      qAnd.filters.push(tradeIdToQuery(stat.tradeId[0], stat));
    } else {
      query.stats.push({
        type: "count",
        value: { min: 1 },
        disabled: stat.disabled,
        filters: stat.tradeId.map((id) => tradeIdToQuery(id, stat)),
      });
    }
  }

  if (filters.veiled && !filters.veiled.disabled) {
    propSet(query.filters, "misc_filters.filters.veiled.option", String(true));
    const veiledCount = filters.veiled.value;
    if (veiledCount > 0) {
      qAnd.filters.push(
        tradeIdToQuery("pseudo.pseudo_number_of_unrevealed_mods", {
          tradeId: ["pseudo.pseudo_number_of_unrevealed_mods"],
          statRef: "# Unrevealed Modifiers",
          text: "Unrevealed Modifiers",
          tag: FilterTag.Pseudo,
          sources: [],
          roll: {
            value: veiledCount,
            min: veiledCount,
            max: undefined,
            default: { min: veiledCount, max: veiledCount },
            dp: false,
            isNegated: false,
          },
          disabled: false,
        }),
      );
    }
  }

  return body;
}

function getMinMax(roll: StatFilter["roll"]) {
  if (!roll) {
    return { min: undefined, max: undefined };
  }

  const sign = roll.tradeInvert ? -1 : 1;
  const a = typeof roll.min === "number" ? roll.min * sign : undefined;
  const b = typeof roll.max === "number" ? roll.max * sign : undefined;

  return !roll.tradeInvert ? { min: a, max: b } : { min: b, max: a };
}

function tradeIdToQuery(id: string, stat: StatFilter) {
  // NOTE: if there will be too many overrides in the future,
  //       consider moving them to stats.ndjson

  const roll = stat.roll;
  let tradeId = id;
  if (stat.option != null) {
    tradeId += `|${stat.option.value}`;
  }

  // NOTE: poe1 overrides, leaving until any for poe2 are added
  // fixes Corrupted Implicit "Bleeding cannot be inflicted on you"
  // if (id === "implicit.stat_1901158930") {
  //   if (stat.roll?.value === 100) {
  //     roll = undefined; // stat semantic type is flag
  //   }
  //   // fixes "Cannot be Poisoned" from Essence
  // } else if (id === "explicit.stat_3835551335") {
  //   if (stat.roll?.value === 100) {
  //     roll = undefined; // stat semantic type is flag
  //   }
  //   // fixes "Instant Recovery" on Flasks
  // } else if (id.endsWith("stat_1526933524")) {
  //   if (stat.roll?.value === 100) {
  //     roll = undefined; // stat semantic type is flag
  //   }
  //   // fixes Delve "Reservation Efficiency of Skills"
  // } else if (id.endsWith("stat_1269219558")) {
  //   roll = { ...roll!, tradeInvert: !roll!.tradeInvert };
  // }

  return {
    id: tradeId,
    value: {
      ...getMinMax(roll),
      // option: stat.option != null ? stat.option.value : undefined,
    },
    disabled: stat.disabled,
  };
}

function nameToQuery(name: string, filters: ItemFilters) {
  if (!filters.discriminator) {
    return name;
  } else {
    return {
      discriminator: filters.discriminator.trade,
      option: name,
    };
  }
}

const EASY_LEGACY_DUPLICATE_TO_FILTER = new Map<
  number,
  {
    count: number;
    values: Array<{
      min?: number;
      max?: number;
      option?: number | string;
    }>;
  }
>([
  [3, { count: 1, values: [{ min: 4 }] }],
  [2, { count: 4, values: [{ min: 1 }, { min: 2 }, { min: 3 }] }],
  [1, { count: 7, values: [{ min: 1 }, { min: 2 }, { max: 2 }] }],
]);

function buildFilterWithValue(
  inFilter: StatFilter,
  inRoll:
    | {
        value: number;
        min: number | undefined;
        max: number | undefined;
      }
    | undefined,
) {
  if (!inRoll) {
    return tradeIdToQuery(inFilter.tradeId[0], inFilter);
  }
  const newFilter = {
    ...inFilter,
    roll: {
      ...inRoll,
      dp: false,
      isNegated: false,
      default: { min: inRoll.value, max: inRoll.value },
    },
  };
  return tradeIdToQuery(newFilter.tradeId[0], newFilter);
}

function buildMageBloodNotFilter(
  duplicateStat: StatFilter,
  legacyOfStats: StatFilter[],
  qAnd: {
    filters: Array<{
      id: string;
      value?: {
        min?: number;
        max?: number;
        option?: number | string;
      };
      disabled?: boolean;
    }>;
  },
) {
  const countFilter: {
    type: "and" | "if" | "count" | "not";
    value?: FilterRange;
    filters: Array<{
      id: string;
      value?: {
        min?: number;
        max?: number;
        option?: number | string;
      };
      disabled?: boolean;
    }>;
    disabled?: boolean;
  } = {
    type: "count",
    filters: [],
  };

  // {
  //   type: "not",
  //   filters: [],
  //   disabled: duplicateStat.disabled,
  // };
  // if (!legacyOfStats.length) {
  //   return filter;
  // }
  // const someLegacy = legacyOfStats[0];
  // const tradeId = someLegacy.tradeId[0].split("|")[0];
  // const myLegacies = new Set(legacyOfStats.map((s) => s.text));

  // filter.filters.push(
  //   ...someLegacy.sources[0].stat.stat.matchers.map((m) => ({
  //     id: `${tradeId}|${m.value}`,
  //     disabled: myLegacies.has(m.string),
  //   })),
  // );

  const knownCount = legacyOfStats.filter((s) => !s.disabled).length;
  const dupCount =
    (duplicateStat.roll!.min as number) ?? duplicateStat.roll!.value;
  if (dupCount + knownCount > 4) {
    throw new Error(
      "not valid Mageblood, reduce duplicates or unselect a Legacy",
    );
  }
  // let useMax: number | undefined;

  if (duplicateStat.disabled) {
    // dont do anything and return after adding to main filters,
    // no duplicate calcs since disabled
    qAnd.filters.push(
      ...legacyOfStats.map((s) => buildFilterWithValue(s, undefined)),
    );
    return;
  }

  // KNOWN 1-4, DUP 0
  if (dupCount === 0) {
    // dont do any min stuff
    qAnd.filters.push(
      ...legacyOfStats.map((s) => buildFilterWithValue(s, undefined)),
    );
    return;
  }

  // KNOWN 4 DUP 0, KNOWN 3 DUP 1, KNOWN 2 DUP 2, KNOWN 1 DUP 3
  if (knownCount + dupCount === 4) {
    // "easy cases"
    // KNOWN 1 DUP 3
    if (dupCount === 3) {
      qAnd.filters.push(
        ...legacyOfStats.map((s) =>
          buildFilterWithValue(s, { value: 4, min: 4, max: undefined }),
        ),
      );
      return;
    }
    // KNOWN 4 DUP 0
    if (dupCount === 0) {
      qAnd.filters.push(
        ...legacyOfStats.map((s) =>
          buildFilterWithValue(s, { value: 1, min: 1, max: undefined }),
        ),
      );
      return;
    }

    // slightly harder cases
    // KNOWN 2 DUP 2 or KNOWN 3 DUP 1
    if (dupCount === 2 || dupCount === 1) {
      qAnd.filters.push(
        ...legacyOfStats.map((s) => buildFilterWithValue(s, undefined)),
      );
      const dupFilter = EASY_LEGACY_DUPLICATE_TO_FILTER.get(dupCount)!;
      countFilter.value = {
        min: dupFilter.count,
      };

      countFilter.filters.push(
        ...legacyOfStats
          .map((s) => buildFilterWithValue(s, undefined))
          .flatMap((legFilter) => {
            return dupFilter.values.map((v) => ({
              ...legFilter,
              value: { ...v },
            }));
          }),
      );

      return countFilter;
    }
  }
  // yuk, "hard cases", will be on edge of complexity possibly
  // KNOWN 1 DUP 1, KNOWN 2 DUP 1, KNOWN 1 DUP 2

  // add existing
  qAnd.filters.push(
    ...legacyOfStats.map((s) => buildFilterWithValue(s, undefined)),
  );

  // precursor data
  const someLegacy = legacyOfStats[0];
  const tradeId = someLegacy.tradeId[0].split("|")[0];
  const legacyTradeIds = someLegacy.sources[0].stat.stat.matchers.map(
    (m) => `${tradeId}|${m.value}`,
  );

  if (dupCount === 1) {
    countFilter.value = { min: 1 };
    countFilter.filters.push(
      ...legacyTradeIds.map((id) => ({
        id,
        value: { min: 2 },
      })),
    );
    return countFilter;
  }
  if (dupCount === 2) {
    // 4 legacies with 2 repeated are always of 2 kinds. At least one of any
    // kind, as it was before, is true for all of them.
    countFilter.value = { min: 2, max: 2 };
    countFilter.filters.push(
      ...legacyTradeIds.map((id) => ({
        id,
        value: { min: 1, max: 3 },
      })),
    );
  }

  return countFilter;
}
