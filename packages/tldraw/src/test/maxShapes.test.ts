import { AssetRecordType, PageRecordType, createShapeId } from '@tldraw/editor'
import { vi } from 'vitest'
import {
	createShapesForAssets,
	defaultHandleExternalEmbedContent,
} from '../lib/defaultExternalContentHandlers'
import { TestEditor } from './TestEditor'

let editor: TestEditor

beforeEach(() => {
	editor = new TestEditor({
		options: { maxShapesPerPage: 5 }, // Set a low limit for testing
	})
})

describe('Maximum shapes behavior', () => {
	describe('when maximum shapes limit is reached', () => {
		beforeEach(() => {
			// Create shapes up to the limit (5 shapes)
			const shapesToCreate = Array.from({ length: 5 }, (_, i) => ({
				id: createShapeId(`shape-${i}`),
				type: 'geo' as const,
				x: i * 50,
				y: 0,
				props: { w: 40, h: 40 },
			}))
			editor.createShapes(shapesToCreate)

			// Verify we're at the limit
			expect(editor.getCurrentPageShapeIds().size).toBe(5)
			expect(editor.canCreateShapes([{ type: 'geo' }])).toBe(false)
		})

		describe('note shape creation', () => {
			it('should handle click creation gracefully without crashing', () => {
				// Set up the note tool
				editor.setCurrentTool('note')
				editor.expectToBeIn('note.idle')

				// Simulate clicking to create a note shape - when max shapes is reached,
				// the note tool immediately cancels and stays in idle
				expect(() => {
					editor.pointerDown(300, 100)
				}).not.toThrow()

				// The note tool should immediately cancel when shape creation fails
				editor.expectToBeIn('note.idle')

				// Complete the pointer interaction
				expect(() => {
					editor.pointerUp(300, 100)
				}).not.toThrow()

				// The tool should remain in idle state
				editor.expectToBeIn('note.idle')

				// Verify no new shapes were created
				expect(editor.getCurrentPageShapeIds().size).toBe(5)
			})

			it('should handle drag creation gracefully without crashing', () => {
				// Set up the note tool
				editor.setCurrentTool('note')
				editor.expectToBeIn('note.idle')

				// Simulate starting to create a note shape - when max shapes is reached,
				// the note tool immediately cancels and stays in idle
				expect(() => {
					editor.pointerDown(300, 100)
				}).not.toThrow()

				// The note tool should immediately cancel when shape creation fails
				editor.expectToBeIn('note.idle')

				// Move and complete the interaction
				expect(() => {
					editor.pointerMove(350, 150)
					editor.pointerUp(350, 150)
				}).not.toThrow()

				// The tool should remain in idle state
				editor.expectToBeIn('note.idle')

				// Verify no new shapes were created
				expect(editor.getCurrentPageShapeIds().size).toBe(5)
			})

			it('should emit max-shapes event when limit is reached', () => {
				const maxShapesHandler = vi.fn()
				editor.addListener('max-shapes', maxShapesHandler)

				// Set up the note tool
				editor.setCurrentTool('note')

				// Try to create a shape that would exceed the limit
				editor.pointerDown(300, 100).pointerUp(300, 100)

				// The max-shapes event should have been emitted
				expect(maxShapesHandler).toHaveBeenCalledWith({
					name: expect.any(String),
					pageId: editor.getCurrentPageId(),
					count: 5,
				})
			})

			it('should properly handle cancellation during pointing state', () => {
				// With the fix, the note tool immediately cancels when max shapes reached,
				// so we test cancellation when the tool is in idle state
				editor.setCurrentTool('note')
				editor.expectToBeIn('note.idle')

				// Cancel should work without throwing even when already in idle
				expect(() => {
					editor.cancel()
				}).not.toThrow()

				// Should transition to select tool when cancelled from idle
				editor.expectToBeIn('select.idle')
			})

			it('should properly handle interruption during pointing state', () => {
				// With the fix, the note tool immediately cancels when max shapes reached,
				// so we test interruption when the tool is in idle state
				editor.setCurrentTool('note')
				editor.expectToBeIn('note.idle')

				// Interrupt should work without throwing even when already in idle
				expect(() => {
					editor.interrupt()
				}).not.toThrow()

				editor.expectToBeIn('note.idle')
			})
		})

		describe('geo shape creation', () => {
			it('should handle geo shape creation gracefully when limit is reached', () => {
				// Set up the geo tool
				editor.setCurrentTool('geo')
				editor.expectToBeIn('geo.idle')

				// Simulate clicking to create a geo shape
				editor.pointerDown(300, 100)
				editor.expectToBeIn('geo.pointing')

				// Complete the click without dragging
				expect(() => {
					editor.pointerUp(300, 100)
				}).not.toThrow()

				// The tool should handle the failure gracefully
				editor.expectToBeIn('geo.idle')

				// Verify no new shapes were created
				expect(editor.getCurrentPageShapeIds().size).toBe(5)
			})

			it('should handle geo shape drag creation gracefully when limit is reached', () => {
				// Set up the geo tool
				editor.setCurrentTool('geo')
				editor.expectToBeIn('geo.idle')

				// Simulate dragging to create a geo shape
				editor.pointerDown(300, 100)
				editor.expectToBeIn('geo.pointing')

				// Move to trigger drag (which attempts to create a shape)
				expect(() => {
					editor.pointerMove(350, 150)
				}).not.toThrow()

				// Complete the interaction
				expect(() => {
					editor.pointerUp(350, 150)
				}).not.toThrow()

				// Verify no new shapes were created
				expect(editor.getCurrentPageShapeIds().size).toBe(5)
			})
		})

		describe('frame shape creation', () => {
			it('should handle frame shape creation gracefully when limit is reached', () => {
				// Set up the frame tool
				editor.setCurrentTool('frame')
				editor.expectToBeIn('frame.idle')

				// Simulate clicking to create a frame shape
				editor.pointerDown(300, 100)
				editor.expectToBeIn('frame.pointing')

				// Complete the click without dragging
				expect(() => {
					editor.pointerUp(300, 100)
				}).not.toThrow()

				// The tool should handle the failure gracefully
				editor.expectToBeIn('frame.idle')

				// Verify no new shapes were created
				expect(editor.getCurrentPageShapeIds().size).toBe(5)
			})
		})
	})

	describe('when shapes can still be created', () => {
		beforeEach(() => {
			// Create only 3 shapes, leaving room for 2 more
			const shapesToCreate = Array.from({ length: 3 }, (_, i) => ({
				id: createShapeId(`shape-${i}`),
				type: 'geo' as const,
				x: i * 50,
				y: 0,
				props: { w: 40, h: 40 },
			}))
			editor.createShapes(shapesToCreate)

			// Verify we can still create shapes
			expect(editor.getCurrentPageShapeIds().size).toBe(3)
			expect(editor.canCreateShapes([{ type: 'geo' }])).toBe(true)
		})

		it('should create note shapes normally when under the limit', () => {
			// Set up the note tool
			editor.setCurrentTool('note')
			editor.expectToBeIn('note.idle')

			// Simulate creating a note shape
			editor.pointerDown(300, 100)
			editor.expectToBeIn('note.pointing')

			editor.pointerUp(300, 100)

			// Should have successfully created a shape and entered editing mode
			expect(editor.getCurrentPageShapeIds().size).toBe(4)
			editor.expectToBeIn('select.editing_shape')
		})

		it('should create geo shapes normally when under the limit', () => {
			// Set up the geo tool
			editor.setCurrentTool('geo')
			editor.expectToBeIn('geo.idle')

			// Simulate creating a geo shape
			editor.pointerDown(300, 100)
			editor.expectToBeIn('geo.pointing')

			editor.pointerUp(300, 100)

			// Should have successfully created a shape
			expect(editor.getCurrentPageShapeIds().size).toBe(4)
			// After creating a shape, tool transitions to select.idle
			editor.expectToBeIn('select.idle')
		})

		it('should create shapes normally with drag when under the limit', () => {
			// Set up the geo tool
			editor.setCurrentTool('geo')
			editor.expectToBeIn('geo.idle')

			// Simulate creating a shape with drag
			editor.pointerDown(300, 100)
			editor.expectToBeIn('geo.pointing')

			editor.pointerMove(350, 150)
			editor.expectToBeIn('select.resizing') // Enters resizing mode during drag creation

			editor.pointerUp(350, 150)

			// Should have successfully created a shape
			expect(editor.getCurrentPageShapeIds().size).toBe(4)
		})
	})

	describe('direct createShapes API behavior', () => {
		it('should return early and not create shapes when limit is reached', () => {
			// Fill to capacity
			const shapesToCreate = Array.from({ length: 5 }, (_, i) => ({
				id: createShapeId(`shape-${i}`),
				type: 'geo' as const,
				x: i * 50,
				y: 0,
				props: { w: 40, h: 40 },
			}))
			editor.createShapes(shapesToCreate)
			expect(editor.getCurrentPageShapeIds().size).toBe(5)

			// Try to create one more shape
			const maxShapesHandler = vi.fn()
			editor.addListener('max-shapes', maxShapesHandler)

			const extraShapeId = createShapeId('extra-shape')
			editor.createShapes([
				{
					id: extraShapeId,
					type: 'geo',
					x: 300,
					y: 100,
					props: { w: 40, h: 40 },
				},
			])

			// Should not have created the extra shape
			expect(editor.getCurrentPageShapeIds().size).toBe(5)
			expect(editor.getShape(extraShapeId)).toBeUndefined()

			// Should have emitted the max-shapes event
			expect(maxShapesHandler).toHaveBeenCalledWith({
				name: expect.any(String),
				pageId: editor.getCurrentPageId(),
				count: 5,
			})
		})

		it('should create shapes normally when under the limit', () => {
			// Create 3 shapes
			const shapesToCreate = Array.from({ length: 3 }, (_, i) => ({
				id: createShapeId(`shape-${i}`),
				type: 'geo' as const,
				x: i * 50,
				y: 0,
				props: { w: 40, h: 40 },
			}))
			editor.createShapes(shapesToCreate)
			expect(editor.getCurrentPageShapeIds().size).toBe(3)

			// Should be able to create 2 more
			const moreShapes = Array.from({ length: 2 }, (_, i) => ({
				id: createShapeId(`more-shape-${i}`),
				type: 'geo' as const,
				x: (i + 3) * 50,
				y: 0,
				props: { w: 40, h: 40 },
			}))
			editor.createShapes(moreShapes)

			// Should have created all shapes
			expect(editor.getCurrentPageShapeIds().size).toBe(5)
			moreShapes.forEach((shape) => {
				expect(editor.getShape(shape.id)).toBeDefined()
			})
		})
	})
})

function fillToLimit(editor: TestEditor, count = 5) {
	const shapes = Array.from({ length: count }, (_, i) => ({
		id: createShapeId(`fill-${i}`),
		type: 'geo' as const,
		x: i * 50,
		y: 0,
		props: { w: 40, h: 40 },
	}))
	editor.createShapes(shapes)
}

describe('duplicateShapes max shapes enforcement', () => {
	it('should not duplicate when limit would be exceeded', () => {
		fillToLimit(editor, 5)
		const maxShapesHandler = vi.fn()
		editor.addListener('max-shapes', maxShapesHandler)

		editor.select(createShapeId('fill-0'))
		editor.duplicateShapes([createShapeId('fill-0')])

		expect(editor.getCurrentPageShapeIds().size).toBe(5)
		expect(maxShapesHandler).toHaveBeenCalled()
	})

	it('should not duplicate any shapes when partial duplication would exceed limit', () => {
		fillToLimit(editor, 4)
		const maxShapesHandler = vi.fn()
		editor.addListener('max-shapes', maxShapesHandler)

		// Try to duplicate 2 shapes when only 1 slot is available
		editor.select(createShapeId('fill-0'), createShapeId('fill-1'))
		editor.duplicateShapes([createShapeId('fill-0'), createShapeId('fill-1')])

		// All-or-nothing: no shapes should be duplicated
		expect(editor.getCurrentPageShapeIds().size).toBe(4)
		expect(maxShapesHandler).toHaveBeenCalled()
	})

	it('should duplicate normally when under the limit', () => {
		fillToLimit(editor, 3)
		const maxShapesHandler = vi.fn()
		editor.addListener('max-shapes', maxShapesHandler)

		editor.duplicateShapes([createShapeId('fill-0')])

		expect(editor.getCurrentPageShapeIds().size).toBe(4)
		expect(maxShapesHandler).not.toHaveBeenCalled()
	})
})

describe('putContentOntoCurrentPage max shapes enforcement', () => {
	it('should not paste when content would exceed limit', () => {
		fillToLimit(editor, 3)
		const content = editor.getContentFromCurrentPage(Array.from(editor.getCurrentPageShapeIds()))!

		// Fill the rest
		editor.createShapes([
			{ id: createShapeId('extra-0'), type: 'geo', x: 500, y: 0, props: { w: 40, h: 40 } },
			{ id: createShapeId('extra-1'), type: 'geo', x: 550, y: 0, props: { w: 40, h: 40 } },
		])
		expect(editor.getCurrentPageShapeIds().size).toBe(5)

		const maxShapesHandler = vi.fn()
		editor.addListener('max-shapes', maxShapesHandler)

		// Try to paste 3 shapes when page is full
		editor.putContentOntoCurrentPage(content)

		expect(editor.getCurrentPageShapeIds().size).toBe(5)
		expect(maxShapesHandler).toHaveBeenCalled()
	})

	it('should paste normally when under the limit', () => {
		fillToLimit(editor, 2)
		const content = editor.getContentFromCurrentPage(Array.from(editor.getCurrentPageShapeIds()))!

		const maxShapesHandler = vi.fn()
		editor.addListener('max-shapes', maxShapesHandler)

		editor.putContentOntoCurrentPage(content)

		// 2 original + 2 pasted = 4
		expect(editor.getCurrentPageShapeIds().size).toBe(4)
		expect(maxShapesHandler).not.toHaveBeenCalled()
	})
})

describe('moveShapesToPage max shapes enforcement', () => {
	it('should not move shapes when target page would exceed limit', () => {
		const page2Id = PageRecordType.createId('page2')
		editor.createPage({ name: 'Page 2', id: page2Id })

		// Fill page 2 to the limit
		editor.setCurrentPage(page2Id)
		fillToLimit(editor, 5)
		expect(editor.getCurrentPageShapeIds().size).toBe(5)

		// Go back to page 1 and create shapes to move
		const page1Id = editor.getPages()[0].id
		editor.setCurrentPage(page1Id)
		editor.createShapes([
			{ id: createShapeId('move-me'), type: 'geo', x: 0, y: 0, props: { w: 40, h: 40 } },
		])

		const maxShapesHandler = vi.fn()
		editor.addListener('max-shapes', maxShapesHandler)

		editor.moveShapesToPage([createShapeId('move-me')], page2Id)

		// Shape should remain on page 1
		expect(editor.getCurrentPageId()).toBe(page1Id)
		expect(editor.getCurrentPageShapeIds().size).toBe(1)
		expect(maxShapesHandler).toHaveBeenCalled()
	})

	it('should move shapes normally when target page has room', () => {
		const page2Id = PageRecordType.createId('page2')
		editor.createPage({ name: 'Page 2', id: page2Id })

		const _page1Id = editor.getPages()[0].id
		editor.createShapes([
			{ id: createShapeId('move-me'), type: 'geo', x: 0, y: 0, props: { w: 40, h: 40 } },
		])

		const maxShapesHandler = vi.fn()
		editor.addListener('max-shapes', maxShapesHandler)

		editor.moveShapesToPage([createShapeId('move-me')], page2Id)

		expect(editor.getCurrentPageId()).toBe(page2Id)
		expect(editor.getCurrentPageShapeIds().size).toBe(1)
		expect(maxShapesHandler).not.toHaveBeenCalled()
	})
})

describe('createShapesForAssets max shapes enforcement', () => {
	function makeImageAsset(id: string) {
		return {
			id: AssetRecordType.createId(id),
			typeName: 'asset' as const,
			type: 'image' as const,
			props: {
				w: 100,
				h: 100,
				mimeType: 'image/png',
				src: 'data:image/png;base64,',
				name: `${id}.png`,
				isAnimated: false,
			},
			meta: {},
		}
	}

	it('should emit max-shapes and return empty array when limit would be exceeded', async () => {
		fillToLimit(editor, 5)
		const maxShapesHandler = vi.fn()
		editor.addListener('max-shapes', maxShapesHandler)

		const asset = makeImageAsset('test-asset')
		const result = await createShapesForAssets(editor, [asset], { x: 0, y: 0 })

		expect(result).toEqual([])
		expect(editor.getCurrentPageShapeIds().size).toBe(5)
		expect(editor.getAsset(asset.id)).toBeUndefined()
		expect(maxShapesHandler).toHaveBeenCalled()
	})

	it('should not create assets when shapes cannot be created', async () => {
		fillToLimit(editor, 4)
		const maxShapesHandler = vi.fn()
		editor.addListener('max-shapes', maxShapesHandler)

		// Try to create 2 shapes when only 1 slot is available
		const assets = [makeImageAsset('a1'), makeImageAsset('a2')]
		const result = await createShapesForAssets(editor, assets, { x: 0, y: 0 })

		expect(result).toEqual([])
		expect(editor.getCurrentPageShapeIds().size).toBe(4)
		// No assets should have been created
		expect(editor.getAsset(assets[0].id)).toBeUndefined()
		expect(editor.getAsset(assets[1].id)).toBeUndefined()
		expect(maxShapesHandler).toHaveBeenCalled()
	})

	it('should create shapes and assets normally when under the limit', async () => {
		fillToLimit(editor, 3)
		const maxShapesHandler = vi.fn()
		editor.addListener('max-shapes', maxShapesHandler)

		const asset = makeImageAsset('ok-asset')
		const result = await createShapesForAssets(editor, [asset], { x: 0, y: 0 })

		expect(result.length).toBe(1)
		expect(editor.getCurrentPageShapeIds().size).toBe(4)
		expect(editor.getAsset(asset.id)).toBeDefined()
		expect(maxShapesHandler).not.toHaveBeenCalled()
	})
})

describe('defaultHandleExternalEmbedContent max shapes enforcement', () => {
	it('should emit max-shapes when embed would exceed limit', () => {
		fillToLimit(editor, 5)
		const maxShapesHandler = vi.fn()
		editor.addListener('max-shapes', maxShapesHandler)

		defaultHandleExternalEmbedContent(editor, {
			url: 'https://www.youtube.com/watch?v=test',
			embed: { width: 400, height: 300 },
			point: { x: 0, y: 0 },
		})

		expect(editor.getCurrentPageShapeIds().size).toBe(5)
		expect(maxShapesHandler).toHaveBeenCalled()
	})

	it('should create embed shape normally when under the limit', () => {
		fillToLimit(editor, 4)
		const maxShapesHandler = vi.fn()
		editor.addListener('max-shapes', maxShapesHandler)

		defaultHandleExternalEmbedContent(editor, {
			url: 'https://www.youtube.com/watch?v=test',
			embed: { width: 400, height: 300 },
			point: { x: 0, y: 0 },
		})

		expect(editor.getCurrentPageShapeIds().size).toBe(5)
		expect(maxShapesHandler).not.toHaveBeenCalled()
	})
})
