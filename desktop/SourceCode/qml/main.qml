import QtQuick 2.9
import QtQuick.Window 2.3
import QtQuick.Controls 2.5
import QtQuick.Controls.Material 2.3
import QtQuick.Controls.Material.impl 2.12


ApplicationWindow
{
    id:rootwindow
    visible: true
    width: 500
    height: 300
    Material.primary: Material.Cyan
    Material.accent: Material.Purple
    Material.theme: Material.Dark
    Component.onCompleted: {
        x = Screen.width / 2 - width / 2
        y = Screen.height / 2 - height / 2
    }
    Text{ Component.onCompleted: { clipboard.setQmlDefaultFont(font) } }

    header: ToolBar
    {
        id:header
        visible: false;
        Row
        {
            anchors.fill: parent
            spacing: 15
            Image
            {
                width: parent.height
                height: parent.height
                source: "qrc:/icon/menuWhite.svg";
                fillMode: Image.Pad
                MouseArea
                {
                    anchors.fill: parent
                    onClicked: sidePanel.visible=true;
                }
            }
            Label
            {
                id:label
                height:25
                anchors.verticalCenter: parent.verticalCenter
                width: parent.width-parent.height
                horizontalAlignment: Qt.AlignLeft
                verticalAlignment: Qt.AlignVCenter
                color:"white"
                font.bold: true
                font.pointSize: 20
                minimumPointSize: 10
                fontSizeMode: Text.Fit
                antialiasing: true
                smooth: true
            }
        }
    }

    function loadMethod(methodName,qmlName){
        mLoader.source = qmlName
        label.text = methodName;
    }

    Column{
        id:columnButton
        anchors.centerIn: parent
        spacing: 5

        MLabel {
            autoWidth: true
            border.width: 2
            radius: 7
            anchors.horizontalCenter: parent.horizontalCenter
            text: qsTr("Select Method")
        }
        Button{
            height: 40
            width: 250
            text:"M-polar fuzzy ELECTRE-1"
            onClicked : columnButton.loadFirstMethod("M-polar fuzzy ELECTRE-1","Electre1.qml")

        }
        Button{
            height: 40
            width: 250
            text:"M-polar fuzzy TOPSIS"
            onClicked : columnButton.loadFirstMethod("M-polar fuzzy TOPSIS", "Topsis.qml")

        }
        Button{
            height: 40
            width: 250
            text:"M-polar fuzzy PROMETHEE"
            onClicked : columnButton.loadFirstMethod("M-polar fuzzy PROMETHEE","Promethee.qml")
        }

        function loadFirstMethod(methodName,qmlName){            
            loadMethod(methodName,qmlName);
            header.visible = true;
            columnButton.visible = false;
            rootwindow.width=Screen.desktopAvailableWidth-50
            rootwindow.height = Screen.desktopAvailableHeight-50
            rootwindow.x = Screen.width / 2 - rootwindow.width / 2
            rootwindow.y = Screen.height / 2 - rootwindow.height / 2
        }
    }

    Loader{
        id:mLoader;
        anchors.fill: parent
    }

    SidePanel{
        id:sidePanel
        visible: false;
        width: Math.min(rootwindow.width, rootwindow.height)/3* 2 > 300 ? 300 : Math.min(rootwindow.width, rootwindow.height)/3* 2
        height:rootwindow.height
    }
}



