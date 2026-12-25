package expo.modules.capturefolder

import android.app.Activity
import android.content.ContentResolver
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.DocumentsContract
import android.provider.DocumentsContract.Document
import expo.modules.kotlin.activityresult.AppContextActivityResultContract
import expo.modules.kotlin.activityresult.AppContextActivityResultLauncher
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

private object FolderPicker : AppContextActivityResultContract<String, Uri?> {
  override fun createIntent(context: Context, input: String) =
    Intent(Intent.ACTION_OPEN_DOCUMENT_TREE).apply {
      addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        val initial = DocumentsContract.buildDocumentUri("com.android.externalstorage.documents", input)
        putExtra(DocumentsContract.EXTRA_INITIAL_URI, initial)
      }
    }

  override fun parseResult(input: String, resultCode: Int, intent: Intent?): Uri? =
    if (resultCode == Activity.RESULT_OK) intent?.data else null
}

class CaptureFolderModule : Module() {
  private val resolver: ContentResolver
    get() = appContext.reactContext?.contentResolver ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("CaptureFolder")

    lateinit var picker: AppContextActivityResultLauncher<String, Uri?>
    RegisterActivityContracts {
      picker = registerForActivityResult(FolderPicker)
    }

    AsyncFunction("pickFolder") Coroutine { ->
      val tree = withContext(Dispatchers.Main) {
        picker.launch("primary:Download/PCAPdroid")
      } ?: return@Coroutine null

      val root = DocumentsContract.buildDocumentUriUsingTree(tree, DocumentsContract.getTreeDocumentId(tree))
      val columns = arrayOf(Document.COLUMN_DISPLAY_NAME, Document.COLUMN_MIME_TYPE)
      val name = resolver.query(root, columns, null, null, null)?.use { cursor ->
        val mime = cursor.getColumnIndexOrThrow(Document.COLUMN_MIME_TYPE)
        check(cursor.moveToFirst() && cursor.getString(mime) == Document.MIME_TYPE_DIR) { "请选择有效的文件夹。" }
        cursor.getString(cursor.getColumnIndexOrThrow(Document.COLUMN_DISPLAY_NAME))
      } ?: error("无法读取所选文件夹。")
      resolver.takePersistableUriPermission(tree, Intent.FLAG_GRANT_READ_URI_PERMISSION)
      mapOf("uri" to tree.toString(), "name" to name)
    }

    AsyncFunction("scanFolder") { uri: String ->
      val tree = Uri.parse(uri)
      check(hasReadGrant(tree)) { "文件夹授权已失效，请重新选择文件夹。" }
      scan(tree)
    }

    AsyncFunction("releaseFolder") { uri: String ->
      val tree = Uri.parse(uri)
      if (hasReadGrant(tree)) {
        resolver.releasePersistableUriPermission(tree, Intent.FLAG_GRANT_READ_URI_PERMISSION)
      }
    }
  }

  private fun hasReadGrant(tree: Uri) = resolver.persistedUriPermissions.any {
    it.uri == tree && it.isReadPermission
  }

  // 一次查询本层文件的元数据，避免对目录中每个文件分别发起跨进程请求。
  private fun scan(tree: Uri): List<Map<String, Any>> {
    val children = DocumentsContract.buildChildDocumentsUriUsingTree(tree, DocumentsContract.getTreeDocumentId(tree))
    val columns = arrayOf(
      Document.COLUMN_DOCUMENT_ID, Document.COLUMN_DISPLAY_NAME, Document.COLUMN_MIME_TYPE,
      Document.COLUMN_SIZE, Document.COLUMN_LAST_MODIFIED
    )
    val files = mutableListOf<Map<String, Any>>()
    val cursor = resolver.query(children, columns, null, null, null) ?: error("无法读取抓包文件夹。")
    cursor.use {
      check(it.extras.getString(DocumentsContract.EXTRA_ERROR) == null) { "无法读取抓包文件夹。" }
      val id = it.getColumnIndexOrThrow(Document.COLUMN_DOCUMENT_ID)
      val displayName = it.getColumnIndexOrThrow(Document.COLUMN_DISPLAY_NAME)
      val mime = it.getColumnIndexOrThrow(Document.COLUMN_MIME_TYPE)
      val size = it.getColumnIndex(Document.COLUMN_SIZE)
      val modified = it.getColumnIndex(Document.COLUMN_LAST_MODIFIED)
      while (it.moveToNext()) {
        val name = it.getString(displayName) ?: continue
        if (!name.endsWith(".pcap", ignoreCase = true) || it.getString(mime) == Document.MIME_TYPE_DIR) continue
        val file = DocumentsContract.buildDocumentUriUsingTree(tree, it.getString(id))
        files.add(mapOf(
          "uri" to file.toString(),
          "name" to name,
          "size" to if (size < 0 || it.isNull(size)) -1L else it.getLong(size),
          "modifiedAt" to if (modified < 0 || it.isNull(modified)) 0L else it.getLong(modified)
        ))
      }
    }
    return files
  }
}
