'use strict';
// Transparent guide window backings (UI/GuideFrameLook.lua, Theme/Theme.lua):
// - "soft": 3-slice radial glow halo behind each shown string, scaled by guideWindow.shade
// - "cloud": layered radial glow cloud behind the whole window, scaled by guideWindow.cloud (5-100%)
// - "dark": feathered dark scrim (GF.veil / band.Veil), scaled by guideWindow.veil
// - "none": no backing

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { runAddon } = require('./helpers/lua');

const near = (a, b) => Math.abs(a - b) < 0.01;

test('Transparent guide window backings: Soft (3-slice glow halo), Cloud (layered glow), Dark, and Off', () => {
	const [out] = runAddon({
		stubs: ['stub_world.lua'],
		addons: ['Polestar'],
		script: `
local w = stub.world
w.addMap(1429, { name = "Elwynn Forest", c = 0, left = 1500, right = -1500, top = 500, bottom = -1500 })
w.moveTo(1429, 48, 42)
Polestar.RegisterPack({ addon = "Polestar_Test", id = "test", format = 1, title = "Test", author = "Test", version = "1", license = "MIT" })
Polestar.Set("behavior.suggestFrom", "test")
Polestar.RegisterGuide({ id = "test/backing", pack = "test", title = "Elwynn Forest", minLevel = 1, maxLevel = 10,
	steps = { { goals = { { t = "accept", quest = 7, title = "Kobold Camp Cleanup", npc = 197, npcName = "Marshal McBride" } } } } })
stub.login()
stub.fire("QUEST_LOG_UPDATE"); stub.advance(0.6)
Polestar.Set("ui.shown", true)
Polestar.Set("ui.style", "transparent")
Polestar.Set("guideWindow.shade", 0.25)

local GF = Polestar.UI.GuideFrame
local function shownShades()
	local n, parts, tex, alpha = 0, 0, "", 0
	for _, s in pairs(GF.shades) do
		if s.shown then
			n = n + 1
			parts = #s.parts
			tex = s.parts[1]:GetTexture() or ""
			local _, _, _, a = s.parts[1]:GetVertexColor()
			alpha = a or 0
		end
	end
	return n, parts, tex, alpha
end

local function cloudAlphas()
	if not (GF.cloud and GF.cloud.parts) then return 0, 0 end
	local _, _, _, a1 = GF.cloud.parts[1]:GetVertexColor()
	local t2 = GF.cloud.parts[2]
	local a2 = 0
	if t2 and t2:IsShown() then
		local _, _, _, v = t2:GetVertexColor()
		a2 = v or 0
	end
	return a1 or 0, a2
end

-- 1. Soft (3-slice glow halo)
Polestar.Set("ui.backing", "soft")
stub.advance(0.1)
local sCount, sParts, sTex, sAlpha = shownShades()
local soft = {
	shades = sCount, parts = sParts, tex = sTex, alpha = sAlpha,
	cloud = GF.cloud and GF.cloud:IsShown() or false, veil = GF.veil:IsShown(),
}

-- 2. Cloud (layered radial glow, driven by guideWindow.cloud up to 100%)
Polestar.Set("ui.backing", "cloud")
Polestar.Set("guideWindow.cloud", 0.3)
stub.advance(0.1)
local cShades = shownShades()
local ca1, ca2 = cloudAlphas()
local cloud30 = {
	shades = cShades,
	cloud = GF.cloud:IsShown(),
	cloudTex = GF.cloud.parts[1]:GetTexture() or "",
	a1 = ca1, a2 = ca2,
	veil = GF.veil:IsShown(),
}

Polestar.Set("guideWindow.cloud", 0.85)
stub.advance(0.1)
local cb1, cb2 = cloudAlphas()
local cloud85 = { a1 = cb1, a2 = cb2 }

-- 3. Dark
Polestar.Set("ui.backing", "dark")
stub.advance(0.1)
local dShades = shownShades()
local dark = { shades = dShades, cloud = GF.cloud:IsShown(), veil = GF.veil:IsShown() }

-- 4. Off
Polestar.Set("ui.backing", "none")
stub.advance(0.1)
local nShades = shownShades()
local none = { shades = nShades, cloud = GF.cloud:IsShown(), veil = GF.veil:IsShown() }

-- 5. Standard style hides cloud even when ui.backing == "cloud"
Polestar.Set("ui.backing", "cloud")
Polestar.Set("ui.style", "standard")
stub.advance(0.1)
local standard = { cloud = GF.cloud:IsShown(), veil = GF.veil:IsShown() }

emit({ soft = soft, cloud30 = cloud30, cloud85 = cloud85, dark = dark, none = none, standard = standard })`,
	}).emitted;

	assert.ok(out.soft.shades > 0, 'Soft backing shades visible strings');
	assert.equal(out.soft.parts, 3, 'Soft halo uses 3-slice glow instead of 9-slice shadow');
	assert.match(out.soft.tex, /glow/, 'Soft halo uses glow texture');
	assert.ok(near(out.soft.alpha, 0.25 * 1.15), `Soft halo alpha scales with shade (got ${out.soft.alpha})`);
	assert.equal(out.soft.cloud, false, 'Soft hides Cloud scrim');
	assert.equal(out.soft.veil, false, 'Soft hides Dark veil');

	assert.equal(out.cloud30.shades, 0, 'Cloud hides per-line shades');
	assert.equal(out.cloud30.cloud, true, 'Cloud shows unified cloud scrim');
	assert.match(out.cloud30.cloudTex, /glow/, 'Cloud scrim uses radial glow texture');
	assert.ok(near(out.cloud30.a1, 0.3 * 1.5), `Cloud base layer scales with guideWindow.cloud (got ${out.cloud30.a1})`);
	assert.equal(out.cloud30.a2, 0, 'Cloud second layer stays off at 30%');
	assert.equal(out.cloud30.veil, false, 'Cloud hides Dark veil');
	assert.equal(out.cloud85.a1, 1, 'Cloud base layer caps at 1 at 85%');
	assert.ok(near(out.cloud85.a2, (0.85 - 0.5) * 1.6), `Cloud second layer deepens above 50% (got ${out.cloud85.a2})`);

	assert.equal(out.dark.shades, 0);
	assert.equal(out.dark.cloud, false);
	assert.equal(out.dark.veil, true);

	assert.equal(out.none.shades, 0);
	assert.equal(out.none.cloud, false);
	assert.equal(out.none.veil, false);

	assert.equal(out.standard.cloud, false, 'Standard style hides Cloud scrim');
	assert.equal(out.standard.veil, false, 'Standard style hides Dark veil');
});

test('Options UI: Backing dropdown exposes Cloud with its own Cloud strength slider (5-100%)', () => {
	const [out] = runAddon({
		stubs: ['stub_world.lua'],
		addons: ['Polestar'],
		script: `
local w = stub.world
w.addMap(1429, { name = "Elwynn Forest", c = 0, left = 1500, right = -1500, top = 500, bottom = -1500 })
w.moveTo(1429, 48, 42)
Polestar.UI.LoadOptions()
stub.login()
stub.advance(0.2)

local rows = {}
for _, c in ipairs(Polestar.UI.Options.AllControls()) do
	if c.key then rows[c.key] = c end
end

local backing = rows["ui.backing"]
local veil = rows["guideWindow.veil"]
local shade = rows["guideWindow.shade"]
local cloud = rows["guideWindow.cloud"]
assert(backing and veil and shade and cloud, "expected ui.backing, guideWindow.veil, guideWindow.shade, and guideWindow.cloud options")

local choices = {}
for _, c in ipairs(backing.choices) do choices[#choices + 1] = c.value .. ":" .. c.label end

local function disabledState(style, bk)
	Polestar.Set("ui.style", style)
	Polestar.Set("ui.backing", bk)
	return {
		backing = backing.disabled and backing.disabled() or false,
		veil = veil.disabled and veil.disabled() or false,
		shade = shade.disabled and shade.disabled() or false,
		cloud = cloud.disabled and cloud.disabled() or false,
	}
end

emit({
	choices = choices,
	cloudRange = { cloud.min, cloud.max },
	shadeRange = { shade.min, shade.max },
	stdSoft = disabledState("standard", "soft"),
	trSoft = disabledState("transparent", "soft"),
	trCloud = disabledState("transparent", "cloud"),
	trDark = disabledState("transparent", "dark"),
	trNone = disabledState("transparent", "none"),
})`,
	}).emitted;

	assert.deepEqual(out.choices, ['soft:Soft', 'cloud:Cloud', 'dark:Dark', 'none:Off']);
	assert.deepEqual(out.cloudRange, [0.05, 1], 'Cloud strength ranges from 5% to 100%');
	assert.deepEqual(out.shadeRange, [0.05, 0.6], 'Soft strength keeps its 5% to 60% range');

	assert.equal(out.stdSoft.backing, true);
	assert.equal(out.stdSoft.shade, true);
	assert.equal(out.stdSoft.cloud, true);
	assert.equal(out.stdSoft.veil, true);

	assert.equal(out.trSoft.shade, false, 'Soft enables Soft strength');
	assert.equal(out.trSoft.cloud, true, 'Soft disables Cloud strength');
	assert.equal(out.trSoft.veil, true, 'Soft disables Dark strength');

	assert.equal(out.trCloud.shade, true, 'Cloud disables Soft strength');
	assert.equal(out.trCloud.cloud, false, 'Cloud enables Cloud strength');
	assert.equal(out.trCloud.veil, true, 'Cloud disables Dark strength');

	assert.equal(out.trDark.shade, true);
	assert.equal(out.trDark.cloud, true);
	assert.equal(out.trDark.veil, false, 'Dark enables Dark strength');

	assert.equal(out.trNone.shade, true);
	assert.equal(out.trNone.cloud, true);
	assert.equal(out.trNone.veil, true);
});
