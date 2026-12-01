import QtQuick
import QtQuick.Controls
import QtQuick.Dialogs
import QtWebView


WebView{
    id:root
    anchors.fill: parent
    property var method
    visible: false
    onVisibleChanged: {
        if(visible) url  = method.stepsFilePath()
        else url = "";
    }

    Button{
        anchors.right: saveButton.left
        anchors.bottom: saveButton.bottom
        text:"Back"
        anchors.rightMargin: 10
        onClicked: root.visible = false;
    }
    Button{
        id:saveButton
        anchors.right: parent.right
        anchors.bottom: parent.bottom
        text:"Save"
        anchors.rightMargin: 20
        onClicked: fileDialog.open()
        FileDialog{
            id:fileDialog
            nameFilters: ["*.html","*.HTML"]
            fileMode: FileDialog.SaveFile
            options: FileDialog.ReadOnly
            onAccepted: {
                method.saveStepsToFile(currentFile);
            }
        }
    }
}
