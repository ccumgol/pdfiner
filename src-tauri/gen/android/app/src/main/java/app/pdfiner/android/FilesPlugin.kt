package app.pdfiner.android

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.provider.DocumentsContract
import android.provider.OpenableColumns
import android.webkit.WebView
import androidx.activity.result.ActivityResult
import androidx.core.content.FileProvider
import app.tauri.annotation.ActivityCallback
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSArray
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import java.io.File
import java.util.concurrent.Executors

// File access for PDFiner on Android (called from src-tauri/src/picker/android.rs).
// Android hands out documents as content:// addresses, not paths. Opened
// documents are copied into the app's private folder for the Rust side to
// read; saved files are written there first and then copied to the document
// the user chose. The web side never sees these addresses.

@InvokeArg
class PickFilesArgs {
  lateinit var dir: String
  lateinit var mimeTypes: Array<String>
}

@InvokeArg
class TakeViewedArgs {
  lateinit var dir: String
}

@InvokeArg
class CreateDocumentArgs {
  lateinit var name: String
  lateinit var mime: String
}

@InvokeArg
class CopyToUriArgs {
  lateinit var path: String
  lateinit var uri: String
}

@InvokeArg
class WriteInFolderArgs {
  lateinit var tree: String
  lateinit var path: String
  lateinit var name: String
  lateinit var mime: String
}

@InvokeArg
class ShareArgs {
  lateinit var path: String
  lateinit var mime: String
}

private const val FALLBACK_NAME = "document.pdf"
private const val PROVIDER_SUFFIX = ".fileprovider"
private const val SHARE_FOLDER = "share"
/** Tells the page that PDFs came in through "Open with" (src/platform/windows.ts). */
private const val VIEWED_HOOK = "window.__pdfinerViewed && window.__pdfinerViewed()"

@TauriPlugin
class FilesPlugin(private val activity: Activity) : Plugin(activity) {
  private val io = Executors.newSingleThreadExecutor()
  private var pickDir: String? = null
  private var webView: WebView? = null
  /** PDFs other apps sent PDFiner ("Open with", "Share"), not taken in yet. */
  private val viewed = mutableListOf<Uri>()
  private var launchTaken = false

  override fun load(webView: WebView) {
    this.webView = webView
    takeLaunchIntent()
  }

  /** PDFiner was already running when another app sent it a PDF. */
  override fun onNewIntent(intent: Intent) {
    if (!noteViewed(intent)) return
    activity.runOnUiThread { webView?.evaluateJavascript(VIEWED_HOOK, null) }
  }

  /** The PDF PDFiner was started with, once (the page may ask before `load`). */
  private fun takeLaunchIntent() {
    synchronized(viewed) {
      if (launchTaken) return
      launchTaken = true
    }
    noteViewed(activity.intent)
  }

  /** Notes the PDFs an "Open with" (VIEW) or "Share" (SEND) intent carries. */
  private fun noteViewed(intent: Intent?): Boolean {
    val uris = if (intent == null) emptyList() else sentUris(intent)
    if (uris.isEmpty()) return false
    synchronized(viewed) { viewed.addAll(uris) }
    return true
  }

  @Suppress("DEPRECATION") // The typed getParcelableExtra needs Android 13.
  private fun sentUris(intent: Intent): List<Uri> = when (intent.action) {
    Intent.ACTION_VIEW -> listOfNotNull(intent.data)
    Intent.ACTION_SEND -> listOfNotNull(intent.getParcelableExtra<Uri>(Intent.EXTRA_STREAM))
    Intent.ACTION_SEND_MULTIPLE -> intent.getParcelableArrayListExtra<Uri>(Intent.EXTRA_STREAM).orEmpty()
    else -> emptyList()
  }

  /** Copies the PDFs sent with "Open with" into `dir` and forgets them. */
  @Command
  fun takeViewed(invoke: Invoke) {
    val args = invoke.parseArgs(TakeViewedArgs::class.java)
    takeLaunchIntent()
    val uris = synchronized(viewed) { viewed.toList().also { viewed.clear() } }
    inBackground(invoke) {
      val files = JSArray()
      uris.forEachIndexed { index, uri -> files.put(copyIn(uri, File(args.dir, "${System.currentTimeMillis()}-$index"))) }
      JSObject().put("files", files)
    }
  }

  /** Runs file copying off the main thread and answers the call when done. */
  private fun inBackground(invoke: Invoke, work: () -> JSObject) {
    io.execute {
      try {
        invoke.resolve(work())
      } catch (ex: Exception) {
        invoke.reject(ex.message ?: ex.javaClass.simpleName)
      }
    }
  }

  @Command
  fun pickFiles(invoke: Invoke) {
    val args = invoke.parseArgs(PickFilesArgs::class.java)
    pickDir = args.dir
    val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
      addCategory(Intent.CATEGORY_OPENABLE)
      type = "*/*"
      putExtra(Intent.EXTRA_MIME_TYPES, args.mimeTypes)
      putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
      addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
    }
    startActivityForResult(invoke, intent, "pickFilesResult")
  }

  @ActivityCallback
  fun pickFilesResult(invoke: Invoke, result: ActivityResult) {
    val uris = pickedUris(result)
    val dir = pickDir ?: return invoke.reject("no folder for opened files")
    inBackground(invoke) {
      val files = JSArray()
      uris.forEachIndexed { index, uri -> files.put(copyIn(uri, File(dir, "${System.currentTimeMillis()}-$index"))) }
      JSObject().put("files", files)
    }
  }

  private fun pickedUris(result: ActivityResult): List<Uri> {
    val data = result.data
    if (result.resultCode != Activity.RESULT_OK || data == null) return emptyList()
    val clip = data.clipData ?: return listOfNotNull(data.data)
    return (0 until clip.itemCount).map { clip.getItemAt(it).uri }
  }

  /** Copies a picked document into `folder` under its own name. */
  private fun copyIn(uri: Uri, folder: File): JSObject {
    folder.mkdirs()
    val name = safeName(displayName(uri))
    val target = File(folder, name)
    val input = activity.contentResolver.openInputStream(uri) ?: throw Exception("cannot read $name")
    input.use { from -> target.outputStream().use { to -> from.copyTo(to) } }
    return JSObject().put("path", target.absolutePath).put("uri", uri.toString()).put("name", name)
  }

  private fun displayName(uri: Uri): String {
    activity.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c ->
      if (c.moveToFirst() && !c.isNull(0)) return c.getString(0)
    }
    return uri.lastPathSegment ?: FALLBACK_NAME
  }

  /** A plain file name: no folders, never empty or hidden. */
  private fun safeName(name: String): String {
    val plain = name.substringAfterLast('/').replace(Regex("[\\\\:*?\"<>|\\p{Cntrl}]"), "_").trim()
    return if (plain.isEmpty() || plain.startsWith(".")) FALLBACK_NAME else plain
  }

  @Command
  fun createDocument(invoke: Invoke) {
    val args = invoke.parseArgs(CreateDocumentArgs::class.java)
    val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
      addCategory(Intent.CATEGORY_OPENABLE)
      type = args.mime
      putExtra(Intent.EXTRA_TITLE, args.name)
    }
    startActivityForResult(invoke, intent, "createDocumentResult")
  }

  @ActivityCallback
  fun createDocumentResult(invoke: Invoke, result: ActivityResult) {
    val uri = result.data?.data
    if (result.resultCode != Activity.RESULT_OK || uri == null) return invoke.resolve(JSObject())
    inBackground(invoke) { JSObject().put("uri", uri.toString()).put("name", safeName(displayName(uri))) }
  }

  @Command
  fun pickFolder(invoke: Invoke) {
    val intent = Intent(Intent.ACTION_OPEN_DOCUMENT_TREE).apply {
      addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
    }
    startActivityForResult(invoke, intent, "pickFolderResult")
  }

  @ActivityCallback
  fun pickFolderResult(invoke: Invoke, result: ActivityResult) {
    val uri = result.data?.data
    if (result.resultCode != Activity.RESULT_OK || uri == null) return invoke.resolve(JSObject())
    inBackground(invoke) { JSObject().put("uri", uri.toString()).put("name", safeName(displayName(treeDocument(uri)))) }
  }

  /** The document that stands for a chosen folder (a tree URI is not one itself). */
  private fun treeDocument(tree: Uri): Uri =
    DocumentsContract.buildDocumentUriUsingTree(tree, DocumentsContract.getTreeDocumentId(tree))

  @Command
  fun copyToUri(invoke: Invoke) {
    val args = invoke.parseArgs(CopyToUriArgs::class.java)
    inBackground(invoke) {
      copyOut(File(args.path), Uri.parse(args.uri))
      JSObject()
    }
  }

  /** Replaces the document's content with the file ("wt": write and cut off the rest). */
  private fun copyOut(file: File, uri: Uri) {
    val output = activity.contentResolver.openOutputStream(uri, "wt") ?: throw Exception("cannot write ${file.name}")
    output.use { to -> file.inputStream().use { from -> from.copyTo(to) } }
  }

  @Command
  fun writeInFolder(invoke: Invoke) {
    val args = invoke.parseArgs(WriteInFolderArgs::class.java)
    inBackground(invoke) {
      val tree = Uri.parse(args.tree)
      val parent = treeDocument(tree)
      // The folder's app renames the new document if the name is taken.
      val created = DocumentsContract.createDocument(activity.contentResolver, parent, args.mime, args.name)
        ?: throw Exception("cannot create ${args.name}")
      copyOut(File(args.path), created)
      JSObject().put("name", displayName(created))
    }
  }

  @Command
  fun share(invoke: Invoke) {
    val args = invoke.parseArgs(ShareArgs::class.java)
    inBackground(invoke) {
      val file = intoShareFolder(File(args.path))
      val uri = FileProvider.getUriForFile(activity, activity.packageName + PROVIDER_SUFFIX, file)
      val send = Intent(Intent.ACTION_SEND).apply {
        type = args.mime
        putExtra(Intent.EXTRA_STREAM, uri)
        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
      }
      activity.runOnUiThread { activity.startActivity(Intent.createChooser(send, file.name)) }
      JSObject()
    }
  }

  /** Closes the app once the web side has asked about unsaved work (the Back button). */
  @Command
  fun leave(invoke: Invoke) {
    activity.runOnUiThread { activity.finish() }
    invoke.resolve()
  }

  /** Only files in cache/share can be shared (res/xml/file_paths.xml). */
  private fun intoShareFolder(source: File): File {
    val folder = File(activity.cacheDir, SHARE_FOLDER).apply { mkdirs() }
    val file = File(folder, source.name)
    if (source.canonicalPath != file.canonicalPath) source.copyTo(file, overwrite = true)
    return file
  }
}
