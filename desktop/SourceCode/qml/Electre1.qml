import QtQuick.Controls 2.5
import QtQuick 2.9
import QtQuick.Controls.Material 2.3
import DMA 1.0

Page {
    id:page
    anchors.fill: parent
    Electre1Method{
        id:electreMethod
        dataModel.rows:alternatives.value
        dataModel.columns: criteria.value
        dataModel.defaultDataText: "0"
        dataModel.defaultHHeaderText: "Criteria"
        dataModel.defaultVHeaderText: "Alternative"
        dataModel.showHeaderIndex: true
        onErrorOccured: function(errorString){
            toaster.toast(errorString,4000);
        }
        onInvalidDataInCell: function(row,column){
            table.higlightCellForError(row,column);
        }
    }

    ScrollView {
        anchors.fill: parent
        contentWidth: parent.width
        contentHeight: inputColumn.height+outputColumn.height
        clip: true
        Column{
            id:inputColumn
            spacing: 5
            padding: 5
            Row{
                spacing: 5
                MSpinLabel{
                    id:alternatives
                    text:"Alternatives"
                }
                MSpinLabel{
                    id:criteria
                    text:"Criteria"
                }
                MSpinLabel{
                    id:subGroupSpinBox
                    text:"Sub Group"
                    min:1
                }
            }   // Row End
            Line{follow:page}
            MLabel{
                autoWidth: true
                text:"Weights"
                color: "cyan"
            }
            TextArea{
                id:weightTextField
                width: page.width
                wrapMode: "WordWrap"
                implicitWidth: 40
                padding: 5
                Keys.onPressed: function(keyEvent){
                    if (keyEvent.key === Qt.Key_V && keyEvent.modifiers & Qt.ControlModifier) {
                        let pastedText = clipboard.commaFormatedText();
                        if(pastedText!==""){
                            text = pastedText;
                            keyEvent.accepted = true
                        }
                    }
                }
            }

            Table{
                id:table
                property int subgroup : subGroupSpinBox.value
                minimizeParent : inputColumn
                maximizeParent: page
                cellWidth : {
                    let cellWidth
                    if(subgroup<=2) cellWidth = 100
                    else cellWidth = subgroup*50
                    if(cellWidth>500)cellWidth = 500
                    return cellWidth;
                }
                model: electreMethod.dataModel

                header:Row{
                    spacing: 5
                    height: 37
                    MLabel{
                        id: dmLabel
                        autoWidth: true
                        text:"Decision Matrix"
                        color: "cyan"
                    }
                }
            } // Table End
        } // inputColumn end
        Column{
            id:outputColumn
            spacing: 5
            padding: 5
            width: parent.width
            anchors.top: inputColumn.bottom
            Line{ follow:page}
            MLabel{
                autoWidth: true
                color: "cyan"
                text: "Solution"
            }
            TextArea{
                id:outPutTextArea
                width: parent.width
                readOnly: true
                padding: 5
                wrapMode: "WordWrap"
            }
        }
    }

    HtmlView{
        id:htmlView
        method:electreMethod
    }

    footer:Rectangle
    {
        id:footer
        anchors.bottom: parent.bottom
        width:page.width
        height: 50
        color: "#268282"

        Row
        {
            anchors.centerIn: parent
            width: parent.width*0.98
            height: parent.height*0.9
            spacing: 4
            x:2;y:2
            Button
            {
                width: implicitWidth
                height: parent.height
                text: "See example"
                font.pixelSize: 15
                onClicked:
                {
                    forceActiveFocus();
                    weightTextField.text = "0.45 , 0.15 , 0.25 , 0.15"
                    alternatives.value = 5;
                    criteria.value = 4;
                    subGroupSpinBox.value = 3
                    electreMethod.setExampleDecisionMakerData()
                    criteria.value = 5;
                    criteria.value = 4;
                }
            }
            Button
            {
                width: implicitWidth
                height: parent.height
                text: "Calculate"
                font.pixelSize: 15
                onClicked:{
                    forceActiveFocus();
                    outPutTextArea.text = electreMethod.calculate(alternatives.value,criteria.value,subGroupSpinBox.value,
                                                                  weightTextField.text,resultonlyCheckBox.checked)
                }
            }

            Button
            {
                id:clearButton
                width: implicitWidth
                height: parent.height
                text: "Clear"
                font.pixelSize: 15
                onClicked:
                {
                    forceActiveFocus();
                    outPutTextArea.clear();
                    alternatives.value = 0;
                    criteria.value = 0;
                    subGroupSpinBox.value =1;
                    weightTextField.clear();
                    electreMethod.clear();
                }
            }

            Button
            {
                width: implicitWidth
                height: parent.height
                text: "Show Steps"
                enabled: !resultonlyCheckBox.checked
                font.pixelSize: 15
                onClicked : {
                    if( !htmlView.visible ){
                        if(electreMethod.hasSteps())
                            htmlView.visible = true
                        else toaster.toast("No data found,try after calculate.",3000)
                    }
                }
            }

            Button
            {
                id:plotButon
                width: implicitWidth
                height: parent.height
                text: "Plot Graph"
                font.pixelSize: 15
                onClicked : electreMethod.plotGraph();
            }

            CheckBox
            {
                id:resultonlyCheckBox
                width: implicitWidth
                height: parent.height*0.70
                anchors.verticalCenter : clearButton.verticalCenter
                anchors.verticalCenterOffset: 2
                text: "Result Only"
                font.bold: true
                checked: true;
                background: Rectangle{
                    color:"#80808080"
                    border.width: 1
                    border.color: "#4f5854"
                }
                Material.accent: "cyan"
                Material.foreground: "white"
            }
        }
    }

    CToaster{ id:toaster}
}

