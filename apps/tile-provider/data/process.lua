-- Tilemaker processing for a clean, Mapbox-style basemap.
-- Layer/class names follow the OpenMapTiles/Mapbox Streets conventions so the
-- shared MapLibre style in packages/maps can read them without per-feature hacks.

function Set(list)
    local set = {}
    for _, value in ipairs(list) do set[value] = true end
    return set
end

-- Keys that can turn a node into a place or a labelled point of interest.
node_keys = {
    "place",
    "amenity",
    "shop",
    "tourism",
    "historic",
    "leisure",
    "office",
    "sport"
}

local roadClasses = Set {
    "motorway", "trunk", "primary", "secondary", "tertiary",
    "minor", "service", "path"
}

local pathValues = Set {
    "path", "footway", "cycleway", "pedestrian", "bridleway",
    "steps", "track"
}

local pavedValues = Set {
    "paved", "asphalt", "cobblestone", "concrete", "concrete:lanes",
    "metal", "paving_stones", "sett", "wood"
}

local unpavedValues = Set {
    "unpaved", "compacted", "dirt", "earth", "fine_gravel", "grass",
    "gravel", "ground", "mud", "pebblestone", "sand", "woodchips"
}

-- Label priority for POIs: lower numbers win the collision fight.
local poiRank = {
    hospital = 4, school = 5, university = 5, college = 5,
    museum = 7, library = 8, park = 8, cinema = 10, theatre = 10,
    restaurant = 11, cafe = 12, bank = 13, post_office = 13,
    pharmacy = 14, fuel = 14, parking = 16, bench = 20
}

function writeBrunnel()
    if Find("bridge") == "yes" or Find("man_made") == "bridge" then
        Attribute("brunnel", "bridge")
    elseif Find("tunnel") == "yes" then
        Attribute("brunnel", "tunnel")
    elseif Find("ford") == "yes" then
        Attribute("brunnel", "ford")
    end
end

function node_function()
    local place = Find("place")
    local name = Find("name")

    -- Cities, towns, villages and neighbourhoods.
    if place ~= "" and name ~= "" then
        Layer("place")
        Attribute("class", place)
        Attribute("name:latin", name)

        if place == "city" then
            AttributeNumeric("rank", Find("capital") ~= "" and 2 or 4)
            MinZoom(4)
        elseif place == "town" then
            AttributeNumeric("rank", 6)
            MinZoom(6)
        elseif place == "village" then
            AttributeNumeric("rank", 8)
            MinZoom(9)
        elseif place == "suburb" or place == "neighbourhood" then
            AttributeNumeric("rank", 10)
            MinZoom(11)
        else
            AttributeNumeric("rank", 12)
            MinZoom(12)
        end
    end

    -- Named points of interest, kept at high zoom to avoid clutter.
    local amenity = Find("amenity")
    local shop = Find("shop")
    local tourism = Find("tourism")
    local historic = Find("historic")
    local leisure = Find("leisure")
    local office = Find("office")
    local sport = Find("sport")

    local poiClass = ""
    local minzoom = 14

    if amenity ~= "" then
        poiClass = amenity
        minzoom = 13
    elseif shop ~= "" then
        poiClass = shop
    elseif tourism ~= "" then
        poiClass = tourism
        minzoom = 13
    elseif historic ~= "" then
        poiClass = historic
        minzoom = 13
    elseif leisure ~= "" then
        poiClass = leisure
        minzoom = 14
    elseif office ~= "" then
        poiClass = office
    elseif sport ~= "" then
        poiClass = sport
    end

    if poiClass ~= "" and name ~= "" then
        Layer("poi")
        Attribute("class", poiClass)
        Attribute("name:latin", name)
        AttributeNumeric("rank", poiRank[poiClass] or 12)
        MinZoom(minzoom)
    end
end

function way_function()
    local highway = Find("highway")
    local waterway = Find("waterway")
    local natural = Find("natural")
    local landuse = Find("landuse")
    local leisure = Find("leisure")
    local amenity = Find("amenity")
    local building = Find("building")
    local name = Find("name")
    local ref = Find("ref")
    local is_closed = IsClosed()

    -- Roads. Links (ramps) share their parent class and get a `ramp` flag,
    -- which keeps the style's class match small and the lines easy to follow.
    if highway ~= "" and highway ~= "proposed" and Find("disused") ~= "yes" then
        local ramp = false
        if string.find(highway, "_link$") then
            ramp = true
            highway = string.sub(highway, 1, -6)
        end

        local class = nil
        local minzoom = 99
        local labelZoom = 99

        if highway == "motorway" or highway == "trunk" then
            class = highway
            minzoom = 4
            labelZoom = 7
        elseif highway == "primary" then
            class = "primary"
            minzoom = 6
            labelZoom = 8
        elseif highway == "secondary" then
            class = "secondary"
            minzoom = 7
            labelZoom = 9
        elseif highway == "tertiary" then
            class = "tertiary"
            minzoom = 9
            labelZoom = 11
        elseif highway == "residential" or highway == "unclassified"
            or highway == "living_street" or highway == "road" then
            class = "minor"
            minzoom = 11
            labelZoom = 12
        elseif highway == "service" then
            class = "service"
            minzoom = 13
            labelZoom = 14
        elseif pathValues[highway] then
            class = "path"
            minzoom = 13
            labelZoom = 14
        end

        if class and not (is_closed and class ~= "path") then
            Layer("transportation", false)
            Attribute("class", class)
            if ramp then AttributeNumeric("ramp", 1) end
            if pathValues[highway] then Attribute("subclass", highway) end
            writeBrunnel()

            local oneway = Find("oneway")
            if oneway == "yes" or oneway == "1" then
                AttributeNumeric("oneway", 1)
            elseif oneway == "-1" then
                AttributeNumeric("oneway", -1)
            end

            local surface = Find("surface")
            if pavedValues[surface] then
                Attribute("surface", "paved", 12)
            elseif unpavedValues[surface] then
                Attribute("surface", "unpaved", 12)
            end

            MinZoom(minzoom)

            if name ~= "" or ref ~= "" then
                Layer("transportation_name", false)
                Attribute("class", class)
                if name ~= "" then Attribute("name:latin", name) end
                if ref ~= "" then Attribute("ref", ref) end
                MinZoom(labelZoom)
            end
        end
    end

    -- Rivers, canals and smaller waterways.
    if waterway ~= "" then
        local class = nil
        local minzoom = 99

        if waterway == "river" then
            class = "river"
            minzoom = 6
        elseif waterway == "canal" then
            class = "canal"
            minzoom = 8
        elseif waterway == "stream" or waterway == "ditch" or waterway == "drain" then
            class = "stream"
            minzoom = 11
        end

        if class then
            Layer("waterway", false)
            Attribute("class", class)
            writeBrunnel()
            MinZoom(minzoom)
        end
    end

    -- Water polygons, including named reservoirs and basins.
    if is_closed and (natural == "water" or landuse == "reservoir" or landuse == "basin") then
        Layer("water", true)
        local water = Find("water")
        if water == "river" then
            Attribute("class", "river")
        elseif water == "reservoir" or landuse == "reservoir" then
            Attribute("class", "reservoir")
        else
            Attribute("class", "lake")
        end
        MinZoom(5)
    end

    -- Natural land cover: the green/sandy backdrop that makes roads pop.
    if is_closed then
        local cover = nil

        if natural == "wood" or natural == "forest" then
            cover = "wood"
        elseif natural == "grassland" or natural == "grass" or natural == "heath"
            or natural == "meadow" or natural == "scrub" then
            cover = "grass"
        elseif natural == "beach" or natural == "sand" then
            cover = "sand"
        elseif landuse == "farmland" or landuse == "field" or landuse == "farm"
            or landuse == "orchard" or landuse == "vineyard"
            or landuse == "plantation" then
            cover = "farmland"
        end

        if cover then
            Layer("landcover", true)
            Attribute("class", cover)
            MinZoom(5)
        end
    end

    -- Human land use: subtle tints for built-up areas and large green spaces.
    if is_closed then
        local use = nil

        if landuse == "residential" or landuse == "commercial"
            or landuse == "industrial" or landuse == "retail"
            or landuse == "railway" then
            use = landuse
        elseif landuse == "cemetery" or amenity == "grave_yard" then
            use = "cemetery"
        elseif landuse == "school" or amenity == "school"
            or amenity == "university" or amenity == "college" then
            use = "school"
        elseif amenity == "hospital" then
            use = "hospital"
        elseif leisure == "park" or leisure == "garden"
            or leisure == "recreation_ground" or leisure == "pitch"
            or leisure == "playground" or landuse == "recreation_ground" then
            use = "park"
        end

        if use then
            Layer("landuse", true)
            Attribute("class", use)
            MinZoom(8)

            if name ~= "" and (use == "park" or use == "school") then
                LayerAsCentroid("poi")
                Attribute("class", use)
                Attribute("name:latin", name)
                AttributeNumeric("rank", poiRank[use] or 12)
                MinZoom(13)
            end
        end
    end

    -- Buildings are only useful at street-level zooms.
    if building ~= "" and is_closed then
        Layer("building", true)
        MinZoom(13)
    end
end
