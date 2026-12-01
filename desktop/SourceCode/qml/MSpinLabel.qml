import QtQuick 2.9

Item{
    id:root
    property int borderWidth: 4
    property alias text: label.text
    property alias textColor : label.textColor
    property color color : "cyan"
    property alias value : spinBox.value
    property bool verticalOrientaion : true
    state: verticalOrientaion ? "vertical" : "horizontal"
    property int cellWidth : 130
    property int cellHeight: 37
    property int max : 500
    property int min :0
    states: [
        State {
            name: "horizontal"
            PropertyChanges {
                target: label
                anchors.top: root.top;
                anchors.left: root.left;
                width: root.width/2
                height: root.height
            }
            PropertyChanges {
                target: spinBox
                anchors.top: root.top;
                anchors.left: label.right;
                anchors.leftMargin : -borderWidth
                width: root.width/2
                height: root.height
            }
            PropertyChanges {
                target:root
                width:2*cellWidth
                height:cellHeight
            }
        },
        State {
            name: "vertical"
            PropertyChanges {
                target: label
                anchors.top: root.top;
                anchors.left: root.left;
                width: root.width
                height: root.height/2
            }
            PropertyChanges {
                target: spinBox
                anchors.top: label.bottom;
                anchors.left: root.left;
                anchors.topMargin: -borderWidth
                width: root.width
                height: root.height/2
            }
            PropertyChanges {
                target:root
                width:cellWidth
                height:2*cellHeight
            }
        }
    ]

    MLabel{
        id:label
        border.width: borderWidth
        color: root.color
    }
    MSpinBox{
        id:spinBox
        border.width: borderWidth
        minimumValue : root.min
        maximumValue : root.max
    }
}
