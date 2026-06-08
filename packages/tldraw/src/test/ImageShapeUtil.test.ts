import { createShapeId, Ellipse2d, Rectangle2d, TLImageShape, lerp } from '@tldraw/editor'
import { TestEditor } from './TestEditor'

let editor: TestEditor

beforeEach(() => {
	editor = new TestEditor()
})

afterEach(() => {
	editor?.dispose()
})

describe('ImageShapeUtil', () => {
	describe('getGeometry', () => {
		it('returns Rectangle2d for normal image shapes', () => {
			const shapeId = createShapeId()
			editor.createShapes([
				{
					id: shapeId,
					type: 'image',
					x: 0,
					y: 0,
					props: {
						w: 100,
						h: 80,
						assetId: null,
						playing: true,
						url: '',
						crop: null,
						flipX: false,
						flipY: false,
						altText: '',
					},
				},
			])

			const shape = editor.getShape<TLImageShape>(shapeId)!
			const util = editor.getShapeUtil(shape)
			const geometry = util.getGeometry(shape)

			expect(geometry).toBeInstanceOf(Rectangle2d)
			expect(geometry.bounds.width).toBe(100)
			expect(geometry.bounds.height).toBe(80)
			expect(geometry.isFilled).toBe(true)
		})

		it('returns Rectangle2d for cropped image shapes that are not circular', () => {
			const shapeId = createShapeId()
			editor.createShapes([
				{
					id: shapeId,
					type: 'image',
					x: 0,
					y: 0,
					props: {
						w: 100,
						h: 80,
						assetId: null,
						playing: true,
						url: '',
						crop: {
							topLeft: { x: 0.1, y: 0.1 },
							bottomRight: { x: 0.9, y: 0.9 },
							isCircle: false,
						},
						flipX: false,
						flipY: false,
						altText: '',
					},
				},
			])

			const shape = editor.getShape<TLImageShape>(shapeId)!
			const util = editor.getShapeUtil(shape)
			const geometry = util.getGeometry(shape)

			expect(geometry).toBeInstanceOf(Rectangle2d)
			expect(geometry.bounds.width).toBe(100)
			expect(geometry.bounds.height).toBe(80)
			expect(geometry.isFilled).toBe(true)
		})

		it('returns Ellipse2d for circle cropped image shapes', () => {
			const shapeId = createShapeId()
			editor.createShapes([
				{
					id: shapeId,
					type: 'image',
					x: 0,
					y: 0,
					props: {
						w: 120,
						h: 90,
						assetId: null,
						playing: true,
						url: '',
						crop: {
							topLeft: { x: 0.1, y: 0.1 },
							bottomRight: { x: 0.9, y: 0.9 },
							isCircle: true,
						},
						flipX: false,
						flipY: false,
						altText: '',
					},
				},
			])

			const shape = editor.getShape<TLImageShape>(shapeId)!
			const util = editor.getShapeUtil(shape)
			const geometry = util.getGeometry(shape)

			expect(geometry).toBeInstanceOf(Ellipse2d)
			expect(geometry.bounds.width).toBe(120)
			expect(geometry.bounds.height).toBe(90)
			expect(geometry.isFilled).toBe(true)
		})

		it('returns Ellipse2d for circle cropped image shapes with different dimensions', () => {
			const shapeId = createShapeId()
			editor.createShapes([
				{
					id: shapeId,
					type: 'image',
					x: 0,
					y: 0,
					props: {
						w: 200,
						h: 150,
						assetId: null,
						playing: true,
						url: '',
						crop: {
							topLeft: { x: 0, y: 0 },
							bottomRight: { x: 1, y: 1 },
							isCircle: true,
						},
						flipX: false,
						flipY: false,
						altText: '',
					},
				},
			])

			const shape = editor.getShape<TLImageShape>(shapeId)!
			const util = editor.getShapeUtil(shape)
			const geometry = util.getGeometry(shape)

			expect(geometry).toBeInstanceOf(Ellipse2d)
			expect(geometry.bounds.width).toBe(200)
			expect(geometry.bounds.height).toBe(150)
			expect(geometry.isFilled).toBe(true)
		})
	})

	describe('getInterpolatedProps', () => {
		function makeShape(overrides: Partial<TLImageShape['props']> = {}): TLImageShape {
			const shapeId = createShapeId()
			editor.createShapes([
				{
					id: shapeId,
					type: 'image',
					x: 0,
					y: 0,
					props: {
						w: 100,
						h: 100,
						assetId: null,
						playing: true,
						url: '',
						crop: null,
						flipX: false,
						flipY: false,
						altText: '',
						...overrides,
					},
				},
			])
			return editor.getShape<TLImageShape>(shapeId)!
		}

		it('interpolates w and h linearly', () => {
			const start = makeShape({ w: 100, h: 100 })
			const end = makeShape({ w: 200, h: 50 })
			const util = editor.getShapeUtil(start)

			const result = util.getInterpolatedProps!(start, end, 0.5)
			expect(result.w).toBeCloseTo(150)
			expect(result.h).toBeCloseTo(75)
		})

		it('returns null crop when both shapes have null crop', () => {
			const start = makeShape({ crop: null })
			const end = makeShape({ crop: null })
			const util = editor.getShapeUtil(start)

			const result = util.getInterpolatedProps!(start, end, 0.5)
			expect(result.crop).toBeNull()
		})

		it('interpolates crop coordinates', () => {
			const start = makeShape({
				crop: { topLeft: { x: 0, y: 0 }, bottomRight: { x: 1, y: 1 } },
			})
			const end = makeShape({
				crop: { topLeft: { x: 0.2, y: 0.2 }, bottomRight: { x: 0.8, y: 0.8 } },
			})
			const util = editor.getShapeUtil(start)

			const result = util.getInterpolatedProps!(start, end, 0.5)
			expect(result.crop!.topLeft.x).toBeCloseTo(0.1)
			expect(result.crop!.topLeft.y).toBeCloseTo(0.1)
			expect(result.crop!.bottomRight.x).toBeCloseTo(0.9)
			expect(result.crop!.bottomRight.y).toBeCloseTo(0.9)
		})

		it('preserves isCircle during interpolation', () => {
			const start = makeShape({
				crop: {
					topLeft: { x: 0.1, y: 0.1 },
					bottomRight: { x: 0.9, y: 0.9 },
					isCircle: true,
				},
			})
			const end = makeShape({
				crop: {
					topLeft: { x: 0.2, y: 0.2 },
					bottomRight: { x: 0.8, y: 0.8 },
					isCircle: true,
				},
			})
			const util = editor.getShapeUtil(start)

			// isCircle should be preserved at all interpolation points
			for (const t of [0, 0.25, 0.5, 0.75, 1]) {
				const result = util.getInterpolatedProps!(start, end, t)
				expect(result.crop!.isCircle).toBe(true)
			}
		})

		it('transitions isCircle at t=0.5 boundary', () => {
			const start = makeShape({
				crop: {
					topLeft: { x: 0, y: 0 },
					bottomRight: { x: 1, y: 1 },
					isCircle: true,
				},
			})
			const end = makeShape({
				crop: {
					topLeft: { x: 0, y: 0 },
					bottomRight: { x: 1, y: 1 },
					isCircle: false,
				},
			})
			const util = editor.getShapeUtil(start)

			// Before midpoint: use start's isCircle
			expect(util.getInterpolatedProps!(start, end, 0.25).crop!.isCircle).toBe(true)
			// After midpoint: use end's isCircle
			expect(util.getInterpolatedProps!(start, end, 0.75).crop!.isCircle).toBe(false)
		})

		it('does not add isCircle when neither shape has it', () => {
			const start = makeShape({
				crop: { topLeft: { x: 0, y: 0 }, bottomRight: { x: 1, y: 1 } },
			})
			const end = makeShape({
				crop: { topLeft: { x: 0.2, y: 0.2 }, bottomRight: { x: 0.8, y: 0.8 } },
			})
			const util = editor.getShapeUtil(start)

			const result = util.getInterpolatedProps!(start, end, 0.5)
			expect('isCircle' in result.crop!).toBe(false)
		})

		it('interpolates from null crop to non-null crop', () => {
			const start = makeShape({ w: 100, h: 100, crop: null })
			const end = makeShape({
				w: 50,
				h: 50,
				crop: { topLeft: { x: 0.25, y: 0.25 }, bottomRight: { x: 0.75, y: 0.75 } },
			})
			const util = editor.getShapeUtil(start)

			const result = util.getInterpolatedProps!(start, end, 0.5)
			// null crop defaults to {0,0}-{1,1} for interpolation
			expect(result.crop!.topLeft.x).toBeCloseTo(lerp(0, 0.25, 0.5))
			expect(result.crop!.bottomRight.x).toBeCloseTo(lerp(1, 0.75, 0.5))
		})
	})

	describe('onResize', () => {
		it('preserves crop values during normal resize', () => {
			const shapeId = createShapeId()
			const crop = {
				topLeft: { x: 0.2, y: 0.3 },
				bottomRight: { x: 0.8, y: 0.7 },
			}
			editor.createShapes([
				{
					id: shapeId,
					type: 'image',
					x: 0,
					y: 0,
					props: {
						w: 200,
						h: 100,
						assetId: null,
						playing: true,
						url: '',
						crop,
						flipX: false,
						flipY: false,
						altText: '',
					},
				},
			])

			const shape = editor.getShape<TLImageShape>(shapeId)!
			const util = editor.getShapeUtil(shape)

			const resized = util.onResize!(shape, {
				handle: 'bottom_right',
				initialBounds: { x: 0, y: 0, w: 200, h: 100 },
				initialShape: shape,
				newPoint: { x: 0, y: 0 },
				mode: 'resize_bounds',
				scaleX: 1.5,
				scaleY: 1.5,
			} as any)!

			// Crop should be unchanged
			expect(resized.props!.crop).toEqual(crop)
			// Shape should be scaled
			expect(resized.props!.w).toBeCloseTo(300)
			expect(resized.props!.h).toBeCloseTo(150)
		})

		it('preserves uncropped size ratio after resize', () => {
			const shapeId = createShapeId()
			const crop = {
				topLeft: { x: 0.25, y: 0.25 },
				bottomRight: { x: 0.75, y: 0.75 },
			}
			editor.createShapes([
				{
					id: shapeId,
					type: 'image',
					x: 0,
					y: 0,
					props: {
						w: 100,
						h: 100,
						assetId: null,
						playing: true,
						url: '',
						crop,
						flipX: false,
						flipY: false,
						altText: '',
					},
				},
			])

			const shape = editor.getShape<TLImageShape>(shapeId)!
			const util = editor.getShapeUtil(shape)

			const resized = util.onResize!(shape, {
				handle: 'bottom_right',
				initialBounds: { x: 0, y: 0, w: 100, h: 100 },
				initialShape: shape,
				newPoint: { x: 0, y: 0 },
				mode: 'resize_bounds',
				scaleX: 2,
				scaleY: 2,
			} as any)!

			// Uncropped size should scale proportionally
			const cropW = crop.bottomRight.x - crop.topLeft.x
			const cropH = crop.bottomRight.y - crop.topLeft.y
			const uncroppedW = resized.props!.w! / cropW
			const uncroppedH = resized.props!.h! / cropH
			expect(uncroppedW / uncroppedH).toBeCloseTo(1, 5) // original was square
		})
	})
})
