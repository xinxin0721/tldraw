import {
	approximately,
	createShapeId,
	TLArrowShape,
	TLShapeId,
	Vec,
} from '@tldraw/editor'
import { getArrowBindings } from '../../lib/shapes/arrow/shared'
import { TestEditor } from '../TestEditor'

let editor: TestEditor

beforeEach(() => {
	editor = new TestEditor()
	editor.selectAll().deleteShapes(editor.getSelectedShapeIds())
})

afterEach(() => {
	editor.selectAll().deleteShapes(editor.getSelectedShapeIds())
})

/**
 * Helper: given an array of original shape IDs and the post-paste page shapes,
 * find the pasted clone of a shape by its `type` and unique `props.w` fingerprint.
 */
function findPastedShape(
	shapes: any[],
	originalId: TLShapeId,
	allOriginals: { id: TLShapeId; type: string; props: any }[]
) {
	const orig = allOriginals.find((s) => s.id === originalId)!
	return shapes.find(
		(s: any) => s.id !== originalId && s.type === orig.type && s.props?.w === orig.props?.w
	)
}

// =============================================================================
// 1. Hierarchy stability: frame, child shapes, and arrows maintain parent-child
//    relationships when pasted into another frame.
// =============================================================================
describe('Paste hierarchy stability', () => {
	it('keeps frame children and arrow hierarchy when pasting a frame into another frame', () => {
		const frame1Id = createShapeId('frame1')
		const frame2Id = createShapeId('frame2')
		const box1Id = createShapeId('box1')
		const box2Id = createShapeId('box2')
		const arrow1Id = createShapeId('arrow1')

		// Source frame with two children and an arrow binding them
		editor.createShapes([
			{ id: frame1Id, type: 'frame', x: 0, y: 0, props: { w: 400, h: 400 } },
			{
				id: box1Id,
				type: 'geo',
				parentId: frame1Id,
				x: 20,
				y: 20,
				props: { w: 80, h: 80 },
			},
			{
				id: box2Id,
				type: 'geo',
				parentId: frame1Id,
				x: 200,
				y: 200,
				props: { w: 80, h: 80 },
			},
			{ id: arrow1Id, type: 'arrow', parentId: frame1Id, x: 0, y: 0 },
		])
		editor.createBindings([
			{
				fromId: arrow1Id,
				toId: box1Id,
				type: 'arrow',
				props: {
					terminal: 'start',
					normalizedAnchor: { x: 0.5, y: 0.5 },
					isExact: false,
					isPrecise: false,
				},
			},
			{
				fromId: arrow1Id,
				toId: box2Id,
				type: 'arrow',
				props: {
					terminal: 'end',
					normalizedAnchor: { x: 0.5, y: 0.5 },
					isExact: false,
					isPrecise: false,
				},
			},
		])

		// Target frame
		editor.createShapes([
			{ id: frame2Id, type: 'frame', x: 600, y: 0, props: { w: 500, h: 500 } },
		])

		// Copy the source frame and paste into the target frame
		editor.select(frame1Id).copy()
		editor.select(frame2Id).paste()

		// Find the pasted clones
		const allShapes = editor.getCurrentPageShapes()
		const newFrame = allShapes.find(
			(s) => s.type === 'frame' && s.id !== frame1Id && s.id !== frame2Id
		)!
		const newBoxes = allShapes
			.filter((s) => s.type === 'geo' && s.id !== box1Id && s.id !== box2Id)
			.sort((a, b) => a.x - b.x)
		const newArrow = allShapes.find(
			(s) => s.type === 'arrow' && s.id !== arrow1Id
		) as TLArrowShape

		expect(newFrame).toBeDefined()
		expect(newBoxes).toHaveLength(2)
		expect(newArrow).toBeDefined()

		// --- ASSERTION 1: Pasted frame is a child of the target frame ---
		expect(newFrame.parentId).toBe(frame2Id)

		// --- ASSERTION 2: Pasted boxes are children of the pasted frame ---
		expect(newBoxes[0].parentId).toBe(newFrame.id)
		expect(newBoxes[1].parentId).toBe(newFrame.id)

		// --- ASSERTION 3: Pasted arrow is a child of the pasted frame ---
		expect(newArrow.parentId).toBe(newFrame.id)

		// --- ASSERTION 4: Arrow bindings point to the NEW boxes ---
		const bindings = getArrowBindings(editor, newArrow)
		expect(bindings.start).toBeDefined()
		expect(bindings.end).toBeDefined()
		expect(bindings.start!.toId).toBe(newBoxes[0].id)
		expect(bindings.end!.toId).toBe(newBoxes[1].id)

		// --- ASSERTION 5: Bindings do NOT reference original shapes ---
		expect(bindings.start!.toId).not.toBe(box1Id)
		expect(bindings.end!.toId).not.toBe(box2Id)
	})

	it('keeps frame children hierarchy when pasting a frame onto the page', () => {
		const frame1Id = createShapeId('frame1')
		const box1Id = createShapeId('box1')
		const box2Id = createShapeId('box2')
		const arrow1Id = createShapeId('arrow1')

		editor.createShapes([
			{ id: frame1Id, type: 'frame', x: 0, y: 0, props: { w: 300, h: 300 } },
			{
				id: box1Id,
				type: 'geo',
				parentId: frame1Id,
				x: 10,
				y: 10,
				props: { w: 60, h: 60 },
			},
			{
				id: box2Id,
				type: 'geo',
				parentId: frame1Id,
				x: 150,
				y: 150,
				props: { w: 60, h: 60 },
			},
			{ id: arrow1Id, type: 'arrow', parentId: frame1Id, x: 0, y: 0 },
		])
		editor.createBindings([
			{
				fromId: arrow1Id,
				toId: box1Id,
				type: 'arrow',
				props: {
					terminal: 'start',
					normalizedAnchor: { x: 0.5, y: 0.5 },
					isExact: false,
					isPrecise: false,
				},
			},
			{
				fromId: arrow1Id,
				toId: box2Id,
				type: 'arrow',
				props: {
					terminal: 'end',
					normalizedAnchor: { x: 0.5, y: 0.5 },
					isExact: false,
					isPrecise: false,
				},
			},
		])

		// Copy and paste onto page (nothing selected)
		editor.select(frame1Id).copy()
		editor.selectNone().paste()

		const allShapes = editor.getCurrentPageShapes()
		const newFrame = allShapes.find(
			(s) => s.type === 'frame' && s.id !== frame1Id
		)!
		const newBoxes = allShapes
			.filter((s) => s.type === 'geo' && s.id !== box1Id && s.id !== box2Id)
			.sort((a, b) => a.x - b.x)
		const newArrow = allShapes.find(
			(s) => s.type === 'arrow' && s.id !== arrow1Id
		) as TLArrowShape

		// Frame is on the page
		expect(newFrame.parentId).toBe(editor.getCurrentPageId())

		// Children are inside the pasted frame, NOT on the page
		expect(newBoxes[0].parentId).toBe(newFrame.id)
		expect(newBoxes[1].parentId).toBe(newFrame.id)

		// Arrow is inside the pasted frame
		expect(newArrow.parentId).toBe(newFrame.id)

		// Arrow bindings point to the new boxes
		const bindings = getArrowBindings(editor, newArrow)
		expect(bindings.start!.toId).toBe(newBoxes[0].id)
		expect(bindings.end!.toId).toBe(newBoxes[1].id)
	})

	it('keeps page-level arrow binding when pasting arrow + bound shapes from different frames', () => {
		const frame1Id = createShapeId('frame1')
		const box1Id = createShapeId('box1')
		const box2Id = createShapeId('box2')
		const arrow1Id = createShapeId('arrow1')

		// Two boxes inside the same frame, arrow at page level
		editor.createShapes([
			{ id: frame1Id, type: 'frame', x: 0, y: 0, props: { w: 400, h: 400 } },
			{
				id: box1Id,
				type: 'geo',
				parentId: frame1Id,
				x: 30,
				y: 30,
				props: { w: 80, h: 80 },
			},
			{
				id: box2Id,
				type: 'geo',
				parentId: frame1Id,
				x: 250,
				y: 250,
				props: { w: 80, h: 80 },
			},
			{ id: arrow1Id, type: 'arrow', x: 0, y: 0 },
		])
		editor.createBindings([
			{
				fromId: arrow1Id,
				toId: box1Id,
				type: 'arrow',
				props: {
					terminal: 'start',
					normalizedAnchor: { x: 0.5, y: 0.5 },
					isExact: false,
					isPrecise: false,
				},
			},
			{
				fromId: arrow1Id,
				toId: box2Id,
				type: 'arrow',
				props: {
					terminal: 'end',
					normalizedAnchor: { x: 0.5, y: 0.5 },
					isExact: false,
					isPrecise: false,
				},
			},
		])

		// Select all four shapes (frame, both boxes, page-level arrow) and copy
		editor.select(frame1Id, arrow1Id).copy()
		editor.selectNone().paste()

		const allShapes = editor.getCurrentPageShapes()
		const newFrame = allShapes.find(
			(s) => s.type === 'frame' && s.id !== frame1Id
		)!
		const newBoxes = allShapes
			.filter((s) => s.type === 'geo' && s.id !== box1Id && s.id !== box2Id)
			.sort((a, b) => a.x - b.x)
		const newArrow = allShapes.find(
			(s) => s.type === 'arrow' && s.id !== arrow1Id
		) as TLArrowShape

		expect(newFrame).toBeDefined()
		expect(newBoxes).toHaveLength(2)
		expect(newArrow).toBeDefined()

		// Children remain inside the pasted frame
		expect(newBoxes[0].parentId).toBe(newFrame.id)
		expect(newBoxes[1].parentId).toBe(newFrame.id)

		// Arrow bindings are remapped to the new boxes
		const bindings = getArrowBindings(editor, newArrow)
		expect(bindings.start).toBeDefined()
		expect(bindings.end).toBeDefined()
		expect(bindings.start!.toId).toBe(newBoxes[0].id)
		expect(bindings.end!.toId).toBe(newBoxes[1].id)

		// Confirm no binding references original shapes
		expect(bindings.start!.toId).not.toBe(box1Id)
		expect(bindings.end!.toId).not.toBe(box2Id)
	})
})

// =============================================================================
// 2. Position correctness: relative positions do not shift abnormally.
// =============================================================================
describe('Paste position correctness', () => {
	it('preserves relative positions of frame children when pasting into another frame', () => {
		const frame1Id = createShapeId('frame1')
		const frame2Id = createShapeId('frame2')
		const box1Id = createShapeId('box1')
		const box2Id = createShapeId('box2')

		editor.createShapes([
			{ id: frame1Id, type: 'frame', x: 0, y: 0, props: { w: 300, h: 300 } },
			{
				id: box1Id,
				type: 'geo',
				parentId: frame1Id,
				x: 20,
				y: 30,
				props: { w: 50, h: 50 },
			},
			{
				id: box2Id,
				type: 'geo',
				parentId: frame1Id,
				x: 200,
				y: 220,
				props: { w: 50, h: 50 },
			},
		])
		editor.createShapes([
			{ id: frame2Id, type: 'frame', x: 600, y: 0, props: { w: 500, h: 500 } },
		])

		// Record original relative positions (child local coords)
		const origBox1 = editor.getShape(box1Id)!
		const origBox2 = editor.getShape(box2Id)!
		const origRelX = origBox2.x - origBox1.x
		const origRelY = origBox2.y - origBox1.y

		editor.select(frame1Id).copy()
		editor.select(frame2Id).paste()

		// Find pasted clones
		const allShapes = editor.getCurrentPageShapes()
		const newBoxes = allShapes
			.filter((s) => s.type === 'geo' && s.id !== box1Id && s.id !== box2Id)
			.sort((a, b) => a.x - b.x)

		expect(newBoxes).toHaveLength(2)

		// Relative LOCAL positions should be preserved exactly
		const newRelX = newBoxes[1].x - newBoxes[0].x
		const newRelY = newBoxes[1].y - newBoxes[0].y
		expect(newRelX).toBe(origRelX)
		expect(newRelY).toBe(origRelY)

		// Local coordinates within the pasted frame should match original
		expect(newBoxes[0].x).toBe(origBox1.x)
		expect(newBoxes[0].y).toBe(origBox1.y)
		expect(newBoxes[1].x).toBe(origBox2.x)
		expect(newBoxes[1].y).toBe(origBox2.y)
	})

	it('preserves relative page positions when pasting multiple page-level shapes into a frame', () => {
		const box1Id = createShapeId('box1')
		const box2Id = createShapeId('box2')
		const frame1Id = createShapeId('frame1')

		editor.createShapes([
			{ id: box1Id, type: 'geo', x: 100, y: 100, props: { w: 60, h: 60 } },
			{ id: box2Id, type: 'geo', x: 300, y: 250, props: { w: 60, h: 60 } },
		])

		// Record original page-space distance
		const origBox1 = editor.getShape(box1Id)!
		const origBox2 = editor.getShape(box2Id)!
		const origDist = Vec.Dist(
			{ x: origBox1.x + 30, y: origBox1.y + 30 },
			{ x: origBox2.x + 30, y: origBox2.y + 30 }
		)

		// Create a target frame
		editor.createShapes([
			{ id: frame1Id, type: 'frame', x: 600, y: 0, props: { w: 600, h: 600 } },
		])

		editor.select(box1Id, box2Id).copy()
		editor.select(frame1Id).paste()

		const allShapes = editor.getCurrentPageShapes()
		const newBoxes = allShapes
			.filter((s) => s.type === 'geo' && s.id !== box1Id && s.id !== box2Id)
			.sort((a, b) => {
				const aBounds = editor.getShapePageBounds(a)!
				const bBounds = editor.getShapePageBounds(b)!
				return aBounds.x - bBounds.x
			})

		expect(newBoxes).toHaveLength(2)

		// Both should be children of the target frame
		expect(newBoxes[0].parentId).toBe(frame1Id)
		expect(newBoxes[1].parentId).toBe(frame1Id)

		// Page-space distance between centers should be preserved
		const newBox1Center = editor.getShapePageBounds(newBoxes[0])!.center
		const newBox2Center = editor.getShapePageBounds(newBoxes[1])!.center
		const newDist = Vec.Dist(newBox1Center, newBox2Center)
		expect(approximately(origDist, newDist, 1)).toBe(true)
	})

	it('places pasted frame at the center of the target frame', () => {
		const frame1Id = createShapeId('frame1')
		const frame2Id = createShapeId('frame2')

		editor.createShapes([
			{ id: frame1Id, type: 'frame', x: 0, y: 0, props: { w: 200, h: 200 } },
			{ id: frame2Id, type: 'frame', x: 500, y: 500, props: { w: 400, h: 400 } },
		])

		editor.select(frame1Id).copy()
		editor.select(frame2Id).paste()

		const newFrame = editor
			.getCurrentPageShapes()
			.find((s) => s.type === 'frame' && s.id !== frame1Id && s.id !== frame2Id)!

		// The pasted frame should be a child of frame2
		expect(newFrame.parentId).toBe(frame2Id)

		// The pasted frame's page center should match frame2's page center
		const frame2Center = editor.getPageCenter(editor.getShape(frame2Id)!)!
		const newFrameCenter = editor.getShapePageBounds(newFrame)!.center

		expect(approximately(frame2Center.x, newFrameCenter.x)).toBe(true)
		expect(approximately(frame2Center.y, newFrameCenter.y)).toBe(true)
	})
})

// =============================================================================
// 3. Arrow binding correctness: bindings point to new shapes, not originals,
//    and are not lost or mis-assigned.
// =============================================================================
describe('Arrow binding correctness on paste', () => {
	it('remaps arrow bindings when pasting frame-level arrow + bound shapes into another frame', () => {
		const frame1Id = createShapeId('frame1')
		const frame2Id = createShapeId('frame2')
		const box1Id = createShapeId('box1')
		const box2Id = createShapeId('box2')
		const arrow1Id = createShapeId('arrow1')

		editor.createShapes([
			{ id: frame1Id, type: 'frame', x: 0, y: 0, props: { w: 400, h: 400 } },
			{
				id: box1Id,
				type: 'geo',
				parentId: frame1Id,
				x: 30,
				y: 30,
				props: { w: 80, h: 80 },
			},
			{
				id: box2Id,
				type: 'geo',
				parentId: frame1Id,
				x: 250,
				y: 250,
				props: { w: 80, h: 80 },
			},
			{ id: arrow1Id, type: 'arrow', parentId: frame1Id, x: 0, y: 0 },
		])
		editor.createBindings([
			{
				fromId: arrow1Id,
				toId: box1Id,
				type: 'arrow',
				props: {
					terminal: 'start',
					normalizedAnchor: { x: 0.5, y: 0.5 },
					isExact: false,
					isPrecise: false,
				},
			},
			{
				fromId: arrow1Id,
				toId: box2Id,
				type: 'arrow',
				props: {
					terminal: 'end',
					normalizedAnchor: { x: 0.5, y: 0.5 },
					isExact: false,
					isPrecise: false,
				},
			},
		])

		editor.createShapes([
			{ id: frame2Id, type: 'frame', x: 600, y: 0, props: { w: 500, h: 500 } },
		])

		editor.select(frame1Id).copy()
		editor.select(frame2Id).paste()

		const allShapes = editor.getCurrentPageShapes()
		const newFrame = allShapes.find(
			(s) => s.type === 'frame' && s.id !== frame1Id && s.id !== frame2Id
		)!
		const newBoxes = allShapes
			.filter((s) => s.type === 'geo' && s.id !== box1Id && s.id !== box2Id)
			.sort((a, b) => a.x - b.x)
		const newArrow = allShapes.find(
			(s) => s.type === 'arrow' && s.id !== arrow1Id
		) as TLArrowShape

		const bindings = getArrowBindings(editor, newArrow)

		// Start binding → new box1 (not original, not missing)
		expect(bindings.start).toBeDefined()
		expect(bindings.start!.toId).toBe(newBoxes[0].id)
		expect(bindings.start!.toId).not.toBe(box1Id)

		// End binding → new box2 (not original, not missing)
		expect(bindings.end).toBeDefined()
		expect(bindings.end!.toId).toBe(newBoxes[1].id)
		expect(bindings.end!.toId).not.toBe(box2Id)

		// The arrow's fromId should be the new arrow itself
		const allBindings = editor.store
			.allRecords()
			.filter((r): r is any => r.typeName === 'binding' && r.type === 'arrow')
		const arrowBindings = allBindings.filter((b) => b.fromId === newArrow.id)
		expect(arrowBindings).toHaveLength(2)
	})

	it('remaps arrow bindings when pasting page-level arrow + shapes onto the page', () => {
		const box1Id = createShapeId('box1')
		const box2Id = createShapeId('box2')
		const arrow1Id = createShapeId('arrow1')

		editor.createShapes([
			{ id: box1Id, type: 'geo', x: 100, y: 100, props: { w: 80, h: 80 } },
			{ id: box2Id, type: 'geo', x: 300, y: 300, props: { w: 80, h: 80 } },
			{ id: arrow1Id, type: 'arrow', x: 150, y: 150 },
		])
		editor.createBindings([
			{
				fromId: arrow1Id,
				toId: box1Id,
				type: 'arrow',
				props: {
					terminal: 'start',
					normalizedAnchor: { x: 0.5, y: 0.5 },
					isExact: false,
					isPrecise: false,
				},
			},
			{
				fromId: arrow1Id,
				toId: box2Id,
				type: 'arrow',
				props: {
					terminal: 'end',
					normalizedAnchor: { x: 0.5, y: 0.5 },
					isExact: false,
					isPrecise: false,
				},
			},
		])

		editor.select(box1Id, box2Id, arrow1Id).copy()
		editor.selectNone().paste()

		const allShapes = editor.getCurrentPageShapes()
		const newBoxes = allShapes
			.filter((s) => s.type === 'geo' && s.id !== box1Id && s.id !== box2Id)
			.sort((a, b) => a.x - b.x)
		const newArrow = allShapes.find(
			(s) => s.type === 'arrow' && s.id !== arrow1Id
		) as TLArrowShape

		const bindings = getArrowBindings(editor, newArrow)

		// Both bindings point to new shapes
		expect(bindings.start).toBeDefined()
		expect(bindings.end).toBeDefined()
		expect(bindings.start!.toId).toBe(newBoxes[0].id)
		expect(bindings.end!.toId).toBe(newBoxes[1].id)

		// NOT original shapes
		expect(bindings.start!.toId).not.toBe(box1Id)
		expect(bindings.end!.toId).not.toBe(box2Id)

		// Original bindings are untouched
		const origBindings = getArrowBindings(editor, editor.getShape(arrow1Id) as TLArrowShape)
		expect(origBindings.start!.toId).toBe(box1Id)
		expect(origBindings.end!.toId).toBe(box2Id)
	})

	it('does not lose or cross-assign bindings when pasting multiple arrows', () => {
		const frame1Id = createShapeId('frame1')
		const frame2Id = createShapeId('frame2')
		const box1Id = createShapeId('box1')
		const box2Id = createShapeId('box2')
		const arrow1Id = createShapeId('arrow1') // start→box1, end→box2
		const arrow2Id = createShapeId('arrow2') // start→box2, end→box1

		editor.createShapes([
			{ id: frame1Id, type: 'frame', x: 0, y: 0, props: { w: 400, h: 400 } },
			{
				id: box1Id,
				type: 'geo',
				parentId: frame1Id,
				x: 20,
				y: 20,
				props: { w: 60, h: 60 },
			},
			{
				id: box2Id,
				type: 'geo',
				parentId: frame1Id,
				x: 200,
				y: 200,
				props: { w: 60, h: 60 },
			},
			{ id: arrow1Id, type: 'arrow', parentId: frame1Id, x: 0, y: 0 },
			{ id: arrow2Id, type: 'arrow', parentId: frame1Id, x: 100, y: 100 },
		])
		editor.createBindings([
			{
				fromId: arrow1Id,
				toId: box1Id,
				type: 'arrow',
				props: {
					terminal: 'start',
					normalizedAnchor: { x: 0.5, y: 0.5 },
					isExact: false,
					isPrecise: false,
				},
			},
			{
				fromId: arrow1Id,
				toId: box2Id,
				type: 'arrow',
				props: {
					terminal: 'end',
					normalizedAnchor: { x: 0.5, y: 0.5 },
					isExact: false,
					isPrecise: false,
				},
			},
			{
				fromId: arrow2Id,
				toId: box2Id,
				type: 'arrow',
				props: {
					terminal: 'start',
					normalizedAnchor: { x: 0.5, y: 0.5 },
					isExact: false,
					isPrecise: false,
				},
			},
			{
				fromId: arrow2Id,
				toId: box1Id,
				type: 'arrow',
				props: {
					terminal: 'end',
					normalizedAnchor: { x: 0.5, y: 0.5 },
					isExact: false,
					isPrecise: false,
				},
			},
		])

		editor.createShapes([
			{ id: frame2Id, type: 'frame', x: 600, y: 0, props: { w: 500, h: 500 } },
		])

		editor.select(frame1Id).copy()
		editor.select(frame2Id).paste()

		const allShapes = editor.getCurrentPageShapes()
		const newBoxes = allShapes
			.filter((s) => s.type === 'geo' && s.id !== box1Id && s.id !== box2Id)
			.sort((a, b) => a.x - b.x)
		const newArrows = allShapes
			.filter((s) => s.type === 'arrow' && s.id !== arrow1Id && s.id !== arrow2Id)
			.sort((a, b) => a.x - b.x) as TLArrowShape[]

		expect(newBoxes).toHaveLength(2)
		expect(newArrows).toHaveLength(2)

		// arrow1 clone: start→newBox1, end→newBox2
		const bind1 = getArrowBindings(editor, newArrows[0])
		expect(bind1.start!.toId).toBe(newBoxes[0].id)
		expect(bind1.end!.toId).toBe(newBoxes[1].id)

		// arrow2 clone: start→newBox2, end→newBox1
		const bind2 = getArrowBindings(editor, newArrows[1])
		expect(bind2.start!.toId).toBe(newBoxes[1].id)
		expect(bind2.end!.toId).toBe(newBoxes[0].id)

		// No NEW binding references original shapes
		const newArrowIds = new Set(newArrows.map((a) => a.id))
		const newBindings = editor.store
			.allRecords()
			.filter(
				(r): r is any =>
					r.typeName === 'binding' && r.type === 'arrow' && newArrowIds.has(r.fromId)
			)
		for (const b of newBindings) {
			expect(b.toId).not.toBe(box1Id)
			expect(b.toId).not.toBe(box2Id)
		}
		// Original bindings still point to originals (untouched)
		const origBind1 = getArrowBindings(editor, editor.getShape(arrow1Id) as TLArrowShape)
		expect(origBind1.start!.toId).toBe(box1Id)
		expect(origBind1.end!.toId).toBe(box2Id)
		const origBind2 = getArrowBindings(editor, editor.getShape(arrow2Id) as TLArrowShape)
		expect(origBind2.start!.toId).toBe(box2Id)
		expect(origBind2.end!.toId).toBe(box1Id)
	})

	it('preserves binding when arrow has only one bound end (start only)', () => {
		const frame1Id = createShapeId('frame1')
		const box1Id = createShapeId('box1')
		const arrow1Id = createShapeId('arrow1')

		editor.createShapes([
			{ id: frame1Id, type: 'frame', x: 0, y: 0, props: { w: 300, h: 300 } },
			{
				id: box1Id,
				type: 'geo',
				parentId: frame1Id,
				x: 50,
				y: 50,
				props: { w: 60, h: 60 },
			},
			{ id: arrow1Id, type: 'arrow', parentId: frame1Id, x: 0, y: 0 },
		])
		editor.createBindings([
			{
				fromId: arrow1Id,
				toId: box1Id,
				type: 'arrow',
				props: {
					terminal: 'start',
					normalizedAnchor: { x: 0.5, y: 0.5 },
					isExact: false,
					isPrecise: false,
				},
			},
		])

		editor.select(frame1Id).copy()
		editor.selectNone().paste()

		const allShapes = editor.getCurrentPageShapes()
		const newBox = allShapes.find((s) => s.type === 'geo' && s.id !== box1Id)!
		const newArrow = allShapes.find(
			(s) => s.type === 'arrow' && s.id !== arrow1Id
		) as TLArrowShape

		const bindings = getArrowBindings(editor, newArrow)
		expect(bindings.start).toBeDefined()
		expect(bindings.start!.toId).toBe(newBox.id)
		expect(bindings.start!.toId).not.toBe(box1Id)
		expect(bindings.end).toBeUndefined()
	})
})

// =============================================================================
// 4. Additional edge cases: rotated frames, preservePosition, and auto-reparent
// =============================================================================
describe('Paste edge cases', () => {
	it('maintains correct positions when pasting frame+children into a rotated frame', () => {
		const frame1Id = createShapeId('frame1')
		const frame2Id = createShapeId('frame2')
		const box1Id = createShapeId('box1')
		const box2Id = createShapeId('box2')
		const arrow1Id = createShapeId('arrow1')

		editor.createShapes([
			{ id: frame1Id, type: 'frame', x: 0, y: 0, props: { w: 200, h: 200 } },
			{
				id: box1Id,
				type: 'geo',
				parentId: frame1Id,
				x: 10,
				y: 10,
				props: { w: 40, h: 40 },
			},
			{
				id: box2Id,
				type: 'geo',
				parentId: frame1Id,
				x: 120,
				y: 120,
				props: { w: 40, h: 40 },
			},
			{ id: arrow1Id, type: 'arrow', parentId: frame1Id, x: 0, y: 0 },
		])
		editor.createBindings([
			{
				fromId: arrow1Id,
				toId: box1Id,
				type: 'arrow',
				props: {
					terminal: 'start',
					normalizedAnchor: { x: 0.5, y: 0.5 },
					isExact: false,
					isPrecise: false,
				},
			},
			{
				fromId: arrow1Id,
				toId: box2Id,
				type: 'arrow',
				props: {
					terminal: 'end',
					normalizedAnchor: { x: 0.5, y: 0.5 },
					isExact: false,
					isPrecise: false,
				},
			},
		])

		// Create a rotated target frame
		editor.createShapes([
			{ id: frame2Id, type: 'frame', x: 500, y: 500, props: { w: 400, h: 400 } },
		])
		editor.select(frame2Id)
		editor.rotateSelection(30)
		editor.selectNone()

		editor.select(frame1Id).copy()
		editor.select(frame2Id).paste()

		const allShapes = editor.getCurrentPageShapes()
		const newFrame = allShapes.find(
			(s) => s.type === 'frame' && s.id !== frame1Id && s.id !== frame2Id
		)!
		const newBoxes = allShapes
			.filter((s) => s.type === 'geo' && s.id !== box1Id && s.id !== box2Id)
			.sort((a, b) => a.x - b.x)
		const newArrow = allShapes.find(
			(s) => s.type === 'arrow' && s.id !== arrow1Id
		) as TLArrowShape

		// Hierarchy preserved
		expect(newFrame.parentId).toBe(frame2Id)
		expect(newBoxes[0].parentId).toBe(newFrame.id)
		expect(newBoxes[1].parentId).toBe(newFrame.id)
		expect(newArrow.parentId).toBe(newFrame.id)

		// Local coords preserved exactly
		expect(newBoxes[0].x).toBe(10)
		expect(newBoxes[0].y).toBe(10)
		expect(newBoxes[1].x).toBe(120)
		expect(newBoxes[1].y).toBe(120)

		// Bindings correct
		const bindings = getArrowBindings(editor, newArrow)
		expect(bindings.start!.toId).toBe(newBoxes[0].id)
		expect(bindings.end!.toId).toBe(newBoxes[1].id)
	})

	it('maintains correct hierarchy with preservePosition paste', () => {
		const frame1Id = createShapeId('frame1')
		const box1Id = createShapeId('box1')
		const box2Id = createShapeId('box2')
		const arrow1Id = createShapeId('arrow1')

		editor.createShapes([
			{ id: frame1Id, type: 'frame', x: 100, y: 100, props: { w: 300, h: 300 } },
			{
				id: box1Id,
				type: 'geo',
				parentId: frame1Id,
				x: 20,
				y: 20,
				props: { w: 50, h: 50 },
			},
			{
				id: box2Id,
				type: 'geo',
				parentId: frame1Id,
				x: 180,
				y: 180,
				props: { w: 50, h: 50 },
			},
			{ id: arrow1Id, type: 'arrow', parentId: frame1Id, x: 0, y: 0 },
		])
		editor.createBindings([
			{
				fromId: arrow1Id,
				toId: box1Id,
				type: 'arrow',
				props: {
					terminal: 'start',
					normalizedAnchor: { x: 0.5, y: 0.5 },
					isExact: false,
					isPrecise: false,
				},
			},
			{
				fromId: arrow1Id,
				toId: box2Id,
				type: 'arrow',
				props: {
					terminal: 'end',
					normalizedAnchor: { x: 0.5, y: 0.5 },
					isExact: false,
					isPrecise: false,
				},
			},
		])

		editor.select(frame1Id).copy()
		editor.deleteShapes([frame1Id])
		editor.selectNone()

		// Paste with preservePosition
		editor.putContentOntoCurrentPage(editor.getClipboard()!, {
			preservePosition: true,
			select: true,
		})

		const allShapes = editor.getCurrentPageShapes()
		const newFrame = allShapes.find((s) => s.type === 'frame')!
		const newBoxes = allShapes
			.filter((s) => s.type === 'geo')
			.sort((a, b) => a.x - b.x)
		const newArrow = allShapes.find((s) => s.type === 'arrow') as TLArrowShape

		// Frame at original position
		expect(newFrame.x).toBe(100)
		expect(newFrame.y).toBe(100)

		// Children maintain local coords
		expect(newBoxes[0].parentId).toBe(newFrame.id)
		expect(newBoxes[1].parentId).toBe(newFrame.id)
		expect(newBoxes[0].x).toBe(20)
		expect(newBoxes[0].y).toBe(20)
		expect(newBoxes[1].x).toBe(180)
		expect(newBoxes[1].y).toBe(180)

		// Arrow still inside frame
		expect(newArrow.parentId).toBe(newFrame.id)

		// Bindings correct
		const bindings = getArrowBindings(editor, newArrow)
		expect(bindings.start!.toId).toBe(newBoxes[0].id)
		expect(bindings.end!.toId).toBe(newBoxes[1].id)
	})

	it('does not auto-reparent pasted frame into the original frame when duplicating', () => {
		// When duplicating a frame by copy+paste, the pasted frame should not
		// be swallowed by the original frame even if its position overlaps.
		const frame1Id = createShapeId('frame1')
		const box1Id = createShapeId('box1')

		editor.createShapes([
			{ id: frame1Id, type: 'frame', x: 0, y: 0, props: { w: 200, h: 200 } },
			{
				id: box1Id,
				type: 'geo',
				parentId: frame1Id,
				x: 20,
				y: 20,
				props: { w: 50, h: 50 },
			},
		])

		editor.select(frame1Id).copy()

		// Use preservePosition to paste at the same location as the original.
		// The pasted frame should NOT be auto-reparented into the original frame.
		editor.putContentOntoCurrentPage(editor.getClipboard()!, {
			preservePosition: true,
			select: true,
		})

		const allShapes = editor.getCurrentPageShapes()
		const newFrame = allShapes.find(
			(s) => s.type === 'frame' && s.id !== frame1Id
		)!
		const newBox = allShapes.find((s) => s.type === 'geo' && s.id !== box1Id)!

		// The pasted frame should be on the page, NOT inside the original frame
		expect(newFrame.parentId).toBe(editor.getCurrentPageId())
		expect(newFrame.parentId).not.toBe(frame1Id)

		// The pasted box should be inside the pasted frame, not the original
		expect(newBox.parentId).toBe(newFrame.id)
		expect(newBox.parentId).not.toBe(frame1Id)
	})
})
