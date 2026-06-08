import { TLArrowShape, TLShapeId, createShapeId } from '@tldraw/editor'
import { getArrowBindings } from '../lib/shapes/arrow/shared'
import { TestEditor } from './TestEditor'

let editor: TestEditor

const ids = {
	frameA: createShapeId('frameA'),
	frameB: createShapeId('frameB'),
	frameC: createShapeId('frameC'),
	box1: createShapeId('box1'),
	box2: createShapeId('box2'),
	box3: createShapeId('box3'),
	arrow1: createShapeId('arrow1'),
	arrow2: createShapeId('arrow2'),
}

beforeEach(() => {
	editor = new TestEditor()
	editor.selectAll().deleteShapes(editor.getSelectedShapeIds())
})

/**
 * Helper: find the pasted copies of shapes. Returns all shapes on the page
 * whose id is NOT in the provided set.
 */
function getPastedShapes(originalIds: Set<TLShapeId>) {
	return editor.getCurrentPageShapes().filter((s) => !originalIds.has(s.id))
}

describe('Pasting frame with children and arrows into another frame', () => {
	it('preserves hierarchy when pasting frame+children+arrow into a target frame', () => {
		// Setup:
		//   frameA (200x200 at 0,0)
		//     box1 (50x50 at 10,10 inside frameA)
		//     box2 (50x50 at 100,10 inside frameA)
		//   arrow1 (page level, binding box1→box2)
		//   frameC (400x400 at 1000,0) — paste target
		editor.createShapes([
			{ id: ids.frameA, type: 'frame', x: 0, y: 0, props: { w: 200, h: 200 } },
			{ id: ids.box1, type: 'geo', parentId: ids.frameA, x: 10, y: 10, props: { w: 50, h: 50 } },
			{ id: ids.box2, type: 'geo', parentId: ids.frameA, x: 100, y: 10, props: { w: 50, h: 50 } },
			{ id: ids.arrow1, type: 'arrow', x: 35, y: 35 },
			{ id: ids.frameC, type: 'frame', x: 1000, y: 0, props: { w: 400, h: 400 } },
		])
		editor.createBindings([
			{
				fromId: ids.arrow1,
				toId: ids.box1,
				type: 'arrow',
				props: {
					terminal: 'start',
					normalizedAnchor: { x: 0.5, y: 0.5 },
					isExact: false,
					isPrecise: false,
				},
			},
			{
				fromId: ids.arrow1,
				toId: ids.box2,
				type: 'arrow',
				props: {
					terminal: 'end',
					normalizedAnchor: { x: 0.5, y: 0.5 },
					isExact: false,
					isPrecise: false,
				},
			},
		])

		const originalIds = new Set(editor.getCurrentPageShapes().map((s) => s.id))

		// Select frameA + arrow1 (box1 and box2 included as descendants of frameA)
		editor.select(ids.frameA, ids.arrow1)
		editor.copy()

		// Now select target frame and paste
		editor.select(ids.frameC)
		editor.paste()

		const pasted = getPastedShapes(originalIds)
		expect(pasted.length).toBe(4) // new frameA, new box1, new box2, new arrow1

		const pastedFrame = pasted.find((s) => s.type === 'frame')!
		const pastedGeos = pasted.filter((s) => s.type === 'geo')
		const pastedArrow = pasted.find((s) => s.type === 'arrow') as TLArrowShape

		expect(pastedFrame).toBeDefined()
		expect(pastedGeos).toHaveLength(2)
		expect(pastedArrow).toBeDefined()

		// 1) Hierarchy: pasted frame should be child of frameC
		expect(pastedFrame.parentId).toBe(ids.frameC)

		// 2) Hierarchy: pasted boxes should be children of the pasted frame
		for (const geo of pastedGeos) {
			expect(geo.parentId).toBe(pastedFrame.id)
		}

		// 3) Hierarchy: pasted arrow should be child of frameC (same level as the pasted frame)
		//    NOT the page, and NOT inside the pasted frame
		expect(pastedArrow.parentId).toBe(ids.frameC)

		// 4) Arrow bindings should point to the pasted boxes, not the originals
		const bindings = getArrowBindings(editor, pastedArrow)
		const pastedGeoIds = new Set(pastedGeos.map((s) => s.id))
		if (bindings.start) {
			expect(pastedGeoIds.has(bindings.start.toId)).toBe(true)
		}
		if (bindings.end) {
			expect(pastedGeoIds.has(bindings.end.toId)).toBe(true)
		}
		// Bindings should exist for both terminals
		expect(bindings.start).toBeDefined()
		expect(bindings.end).toBeDefined()
	})

	it('preserves arrow bindings when pasting frame+arrow to page level', () => {
		// Setup: frameA with box1, box2; arrow binding box1→box2
		editor.createShapes([
			{ id: ids.frameA, type: 'frame', x: 0, y: 0, props: { w: 200, h: 200 } },
			{ id: ids.box1, type: 'geo', parentId: ids.frameA, x: 10, y: 10, props: { w: 50, h: 50 } },
			{ id: ids.box2, type: 'geo', parentId: ids.frameA, x: 100, y: 10, props: { w: 50, h: 50 } },
			{ id: ids.arrow1, type: 'arrow', x: 35, y: 35 },
		])
		editor.createBindings([
			{
				fromId: ids.arrow1,
				toId: ids.box1,
				type: 'arrow',
				props: {
					terminal: 'start',
					normalizedAnchor: { x: 0.5, y: 0.5 },
					isExact: false,
					isPrecise: false,
				},
			},
			{
				fromId: ids.arrow1,
				toId: ids.box2,
				type: 'arrow',
				props: {
					terminal: 'end',
					normalizedAnchor: { x: 0.5, y: 0.5 },
					isExact: false,
					isPrecise: false,
				},
			},
		])

		const originalIds = new Set(editor.getCurrentPageShapes().map((s) => s.id))

		editor.select(ids.frameA, ids.arrow1)
		editor.copy()
		editor.selectNone()
		editor.paste()

		const pasted = getPastedShapes(originalIds)
		const pastedArrow = pasted.find((s) => s.type === 'arrow') as TLArrowShape
		const pastedGeos = pasted.filter((s) => s.type === 'geo')

		expect(pastedArrow).toBeDefined()
		expect(pastedGeos).toHaveLength(2)

		// Arrow bindings should point to pasted copies, not originals
		const bindings = getArrowBindings(editor, pastedArrow)
		expect(bindings.start).toBeDefined()
		expect(bindings.end).toBeDefined()
		const pastedGeoIds = new Set(pastedGeos.map((s) => s.id))
		expect(pastedGeoIds.has(bindings.start!.toId)).toBe(true)
		expect(pastedGeoIds.has(bindings.end!.toId)).toBe(true)

		// Arrow should NOT be bound to original shapes
		expect(bindings.start!.toId).not.toBe(ids.box1)
		expect(bindings.end!.toId).not.toBe(ids.box2)
	})

	it('preserves hierarchy when pasting two frames connected by an arrow into a target frame', () => {
		// Setup:
		//   frameA (200x200 at 0,0) with box1
		//   frameB (200x200 at 300,0) with box2
		//   arrow1 (page level, binding box1→box2)
		//   frameC (800x400 at 1000,0) — paste target
		editor.createShapes([
			{ id: ids.frameA, type: 'frame', x: 0, y: 0, props: { w: 200, h: 200 } },
			{ id: ids.box1, type: 'geo', parentId: ids.frameA, x: 50, y: 50, props: { w: 50, h: 50 } },
			{ id: ids.frameB, type: 'frame', x: 300, y: 0, props: { w: 200, h: 200 } },
			{ id: ids.box2, type: 'geo', parentId: ids.frameB, x: 50, y: 50, props: { w: 50, h: 50 } },
			{ id: ids.arrow1, type: 'arrow', x: 125, y: 75 },
			{ id: ids.frameC, type: 'frame', x: 1000, y: 0, props: { w: 800, h: 400 } },
		])
		editor.createBindings([
			{
				fromId: ids.arrow1,
				toId: ids.box1,
				type: 'arrow',
				props: {
					terminal: 'start',
					normalizedAnchor: { x: 0.5, y: 0.5 },
					isExact: false,
					isPrecise: false,
				},
			},
			{
				fromId: ids.arrow1,
				toId: ids.box2,
				type: 'arrow',
				props: {
					terminal: 'end',
					normalizedAnchor: { x: 0.5, y: 0.5 },
					isExact: false,
					isPrecise: false,
				},
			},
		])

		const originalIds = new Set(editor.getCurrentPageShapes().map((s) => s.id))

		editor.select(ids.frameA, ids.frameB, ids.arrow1)
		editor.copy()

		// Paste into frameC
		editor.select(ids.frameC)
		editor.paste()

		const pasted = getPastedShapes(originalIds)
		expect(pasted.length).toBe(5) // 2 frames, 2 boxes, 1 arrow

		const pastedFrames = pasted.filter((s) => s.type === 'frame')
		const pastedGeos = pasted.filter((s) => s.type === 'geo')
		const pastedArrow = pasted.find((s) => s.type === 'arrow') as TLArrowShape

		// Both pasted frames should be children of frameC
		for (const frame of pastedFrames) {
			expect(frame.parentId).toBe(ids.frameC)
		}

		// Boxes should be children of their respective pasted frames
		for (const geo of pastedGeos) {
			const parentIsAPastedFrame = pastedFrames.some((f) => f.id === geo.parentId)
			expect(parentIsAPastedFrame).toBe(true)
		}

		// Arrow should be a child of frameC (same level as the pasted frames)
		expect(pastedArrow.parentId).toBe(ids.frameC)

		// Arrow bindings should point to pasted boxes
		const bindings = getArrowBindings(editor, pastedArrow)
		expect(bindings.start).toBeDefined()
		expect(bindings.end).toBeDefined()
		const pastedGeoIds = new Set(pastedGeos.map((s) => s.id))
		expect(pastedGeoIds.has(bindings.start!.toId)).toBe(true)
		expect(pastedGeoIds.has(bindings.end!.toId)).toBe(true)
	})

	it('arrow is not incorrectly reparented into the pasted frame during auto-reparent', () => {
		// Setup: frameA contains box1 and box2, arrow at page level connecting them.
		// Paste to page level (no frame selected). Arrow's center may fall inside
		// the pasted frame, but it should NOT be reparented into it.
		editor.createShapes([
			{ id: ids.frameA, type: 'frame', x: 0, y: 0, props: { w: 200, h: 200 } },
			{ id: ids.box1, type: 'geo', parentId: ids.frameA, x: 10, y: 10, props: { w: 50, h: 50 } },
			{ id: ids.box2, type: 'geo', parentId: ids.frameA, x: 120, y: 120, props: { w: 50, h: 50 } },
			{ id: ids.arrow1, type: 'arrow', x: 35, y: 35 },
		])
		editor.createBindings([
			{
				fromId: ids.arrow1,
				toId: ids.box1,
				type: 'arrow',
				props: {
					terminal: 'start',
					normalizedAnchor: { x: 0.5, y: 0.5 },
					isExact: false,
					isPrecise: false,
				},
			},
			{
				fromId: ids.arrow1,
				toId: ids.box2,
				type: 'arrow',
				props: {
					terminal: 'end',
					normalizedAnchor: { x: 0.5, y: 0.5 },
					isExact: false,
					isPrecise: false,
				},
			},
		])

		const originalIds = new Set(editor.getCurrentPageShapes().map((s) => s.id))

		editor.select(ids.frameA, ids.arrow1)
		editor.copy()
		editor.selectNone()
		editor.paste()

		const pasted = getPastedShapes(originalIds)
		const pastedFrame = pasted.find((s) => s.type === 'frame')!
		const pastedArrow = pasted.find((s) => s.type === 'arrow') as TLArrowShape

		// Debug: see where arrow ended up
		// const arrowParent = editor.getShape(pastedArrow.parentId as any)
		// console.log('pastedFrame.id', pastedFrame.id)
		// console.log('pastedFrame.parentId', pastedFrame.parentId)
		// console.log('pastedArrow.parentId', pastedArrow.parentId)
		// console.log('arrowParent type', arrowParent?.type)
		// console.log('arrowParent === pastedFrame?', arrowParent?.id === pastedFrame.id)
		// console.log('original frameA id', ids.frameA)

		// Arrow should be at the same parent level as the pasted frame
		// (both at page level, or both in the same container)
		expect(pastedArrow.parentId).toBe(pastedFrame.parentId)

		// Arrow should NOT be a child of the pasted frame
		expect(pastedArrow.parentId).not.toBe(pastedFrame.id)
	})

	it('arrow does not get kicked out when pasting into a sufficiently large target frame', () => {
		// Setup: frameA(200x200) with box1 and box2, arrow connecting them
		// frameC is very large (800x800) — everything should fit
		editor.createShapes([
			{ id: ids.frameA, type: 'frame', x: 0, y: 0, props: { w: 200, h: 200 } },
			{ id: ids.box1, type: 'geo', parentId: ids.frameA, x: 10, y: 10, props: { w: 50, h: 50 } },
			{ id: ids.box2, type: 'geo', parentId: ids.frameA, x: 120, y: 120, props: { w: 50, h: 50 } },
			{ id: ids.arrow1, type: 'arrow', x: 35, y: 35 },
			{ id: ids.frameC, type: 'frame', x: 1000, y: 0, props: { w: 800, h: 800 } },
		])
		editor.createBindings([
			{
				fromId: ids.arrow1,
				toId: ids.box1,
				type: 'arrow',
				props: {
					terminal: 'start',
					normalizedAnchor: { x: 0.5, y: 0.5 },
					isExact: false,
					isPrecise: false,
				},
			},
			{
				fromId: ids.arrow1,
				toId: ids.box2,
				type: 'arrow',
				props: {
					terminal: 'end',
					normalizedAnchor: { x: 0.5, y: 0.5 },
					isExact: false,
					isPrecise: false,
				},
			},
		])

		const originalIds = new Set(editor.getCurrentPageShapes().map((s) => s.id))

		editor.select(ids.frameA, ids.arrow1)
		editor.copy()
		editor.select(ids.frameC)
		editor.paste()

		const pasted = getPastedShapes(originalIds)
		const pastedFrame = pasted.find((s) => s.type === 'frame')!
		const pastedArrow = pasted.find((s) => s.type === 'arrow') as TLArrowShape

		// Both should be in frameC — arrow should NOT be kicked out
		expect(pastedFrame.parentId).toBe(ids.frameC)
		expect(pastedArrow.parentId).toBe(ids.frameC)

		// Arrow bindings should be intact
		const bindings = getArrowBindings(editor, pastedArrow)
		expect(bindings.start).toBeDefined()
		expect(bindings.end).toBeDefined()
	})

	it('positions pasted content centered in the target frame', () => {
		editor.createShapes([
			{ id: ids.frameA, type: 'frame', x: 0, y: 0, props: { w: 100, h: 100 } },
			{ id: ids.box1, type: 'geo', parentId: ids.frameA, x: 10, y: 10, props: { w: 30, h: 30 } },
			{ id: ids.frameC, type: 'frame', x: 1000, y: 0, props: { w: 400, h: 400 } },
		])

		editor.select(ids.frameA)
		editor.copy()
		editor.select(ids.frameC)
		editor.paste()

		const pasted = editor
			.getCurrentPageShapes()
			.filter((s) => s.id !== ids.frameA && s.id !== ids.box1 && s.id !== ids.frameC)
		const pastedFrame = pasted.find((s) => s.type === 'frame')!

		expect(pastedFrame.parentId).toBe(ids.frameC)

		// The pasted frame should be approximately centered in frameC
		const frameCBounds = editor.getShapePageBounds(ids.frameC)!
		const pastedFrameBounds = editor.getShapePageBounds(pastedFrame.id)!
		const frameCCenter = frameCBounds.center
		const pastedCenter = pastedFrameBounds.center

		// Allow 1px tolerance
		expect(Math.abs(frameCCenter.x - pastedCenter.x)).toBeLessThan(1)
		expect(Math.abs(frameCCenter.y - pastedCenter.y)).toBeLessThan(1)
	})
})
