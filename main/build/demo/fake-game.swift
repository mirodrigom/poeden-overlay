// A window that behaves like Path of Exile 2 in what the overlay needs: its
// title, and copying the item with Ctrl + C. It writes down what it receives.
// Build: swiftc fake-game.swift
// Usage: fake-game <item.txt> <game.log> [fullscreen]
import AppKit

let arguments = CommandLine.arguments
let item = try! String(contentsOfFile: arguments[1], encoding: .utf8)
let logPath = arguments[2]
let isFullscreen = arguments.contains("fullscreen")

func write(_ line: String) {
  if !FileManager.default.fileExists(atPath: logPath) {
    FileManager.default.createFile(atPath: logPath, contents: nil)
  }
  let file = FileHandle(forWritingAtPath: logPath)!
  file.seekToEndOfFile()
  file.write((line + "\n").data(using: .utf8)!)
  file.closeFile()
}

class Game: NSObject, NSApplicationDelegate, NSWindowDelegate {
  var window: NSWindow!

  func applicationDidFinishLaunching(_ notification: Notification) {
    window = NSWindow(
      contentRect: NSScreen.main!.visibleFrame.insetBy(dx: 80, dy: 60),
      styleMask: [.titled, .closable, .resizable],
      backing: .buffered,
      defer: false)
    window.title = "Path of Exile 2"
    window.backgroundColor = .darkGray
    window.collectionBehavior = .fullScreenPrimary
    window.delegate = self
    window.makeKeyAndOrderFront(nil)
    NSApp.activate(ignoringOtherApps: true)
    NSEvent.addLocalMonitorForEvents(matching: .keyDown, handler: onKey)
    if isFullscreen { window.toggleFullScreen(nil) } else { ready() }
  }

  func windowDidEnterFullScreen(_ notification: Notification) { ready() }

  func ready() {
    let size = window.contentLayoutRect.size
    write("ready \(Int(size.width))x\(Int(size.height))")
  }

  func onKey(_ event: NSEvent) -> NSEvent? {
    let modifiers = event.modifierFlags.intersection([.control, .command, .option, .shift])
    let board = NSPasteboard.general
    switch (event.charactersIgnoringModifiers?.lowercased(), modifiers) {
    case ("c", .control):
      board.clearContents()
      board.setString(item, forType: .string)
      write("copy")
    case ("v", .command):
      write("paste " + (board.string(forType: .string) ?? ""))
    case ("\r", []):
      write("enter")
    default:
      break
    }
    return nil
  }

  func applicationShouldTerminateAfterLastWindowClosed(_ app: NSApplication) -> Bool { true }
}

let game = Game()
NSApplication.shared.setActivationPolicy(.regular)
NSApplication.shared.delegate = game
NSApplication.shared.run()
