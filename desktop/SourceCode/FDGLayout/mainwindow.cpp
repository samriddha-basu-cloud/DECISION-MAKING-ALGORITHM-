/*
MIT License
Copyright (c) 2021 Ramesh Choudhary
*/

#include "mainwindow.h"
#include "ui_mainwindow.h"
#include "scene.h"
#include<QFileDialog>
#include<QDebug>

MainWindow::MainWindow(QWidget *parent) :
    QMainWindow(parent),
    ui(new Ui::MainWindow)
{
    ui->setupUi(this);
    resize(900,800);
    setWindowTitle("FDG Layout");

    scene = new Scene(this);
    view = new View(ui->centralwidget);
    ui->verticalLayout->addWidget(view);
    graphLayout = new GraphLayout(QList<QList<bool>>(),scene,view);

    scene->setBackgroundBrush(QBrush("black"));
    view->setScene(scene);
    ui->settingFrame->hide();
    ui->menubar->addAction(ui->actionSetting);
    ui->menubar->addAction(ui->actionZoomIn);
    ui->menubar->addAction(ui->actionZoomOut);
    ui->menubar->addAction(ui->actionFitInView);
    ui->menubar->addAction(ui->actionClose);

    connect(ui->actionSetting,&QAction::triggered,this,[this](){
        if(ui->settingFrame->isVisible())ui->settingFrame->hide();
        else ui->settingFrame->show();
        graphLayout->fitInView();
    });

    connect(ui->actionZoomIn,&QAction::triggered,this,[this](){
        view->scaleView(1);
    });

    connect(ui->actionZoomOut,&QAction::triggered,this,[this](){
        view->scaleView(-1);
    });

    connect(ui->actionFitInView,&QAction::triggered,this,[this](){
        graphLayout->fitInView();
    });


    connect(ui->actionClose,&QAction::triggered,this,[this](){
        close();
    });


    ui->animationSpeedSpinBox->setRange(0,50);
    ui->animationSpeedSpinBox->setValue(48);

    ui->mechanicalForceSlider->setRange(0,6000);
    ui->mechanicalForceSlider->setValue(500);
    ui->electricalForceSlider->setRange(0,99999999);
    ui->electricalForceSlider->setValue(1353383);

    ui->nodeSizeSpinBox->setValue(20);
    ui->nodeSizeSpinBox->setRange(1,50);
    ui->EdgeSizeSpinBox->setValue(3);
    ui->EdgeSizeSpinBox->setRange(1,25);
    ui->dragSpinBox->setRange(0,1000);
    ui->dragSpinBox->setValue(4);
    ui->maxSpeedSpinBox->setRange(1,1000);
    ui->maxSpeedSpinBox->setValue(70);

    connect(view,&View::transformed,this,[this](){
        QTransform t = view->transform();
        int edgeSize = (edgeWidthFactor/3)+edgeWidthFactor/(t.m11()*1.414);
        graphLayout->setEdgeSize(edgeSize);
        int nodeSize =  (nodeRadiusFactor/3)+nodeRadiusFactor/(t.m11()*1.414);
        graphLayout->setNodeRadius(nodeSize);
    });

    graphLayout->startAnimation();
}

MainWindow::~MainWindow()
{
    delete graphLayout;
    delete view;
    delete ui;
}

void MainWindow::loadFromAdjacencyMatrix(QList<QList<bool>> data ,QStringList nodeNameList){
    graphLayout->loadAdjacencyMatrix(data,nodeNameList);
}

void MainWindow::loadFromAdjacencyMatrix(QString data)
{
    graphLayout->loadAdjacencyMatrix(data,QStringList());
}


void MainWindow::fitInView()
{
    graphLayout->fitInView();
}

void MainWindow::on_dragSpinBox_valueChanged(int arg1)
{
    graphLayout->setDRAG(arg1*0.001f);
}

void MainWindow::on_animationSpeedSpinBox_valueChanged(int arg1)
{
    if(arg1==0)graphLayout->setFrameInterval(0);
    else  graphLayout->setFrameInterval(1001-arg1*20);
}

void MainWindow::on_EdgeSizeSpinBox_valueChanged(int arg1)
{
    QTransform t = view->transform();
    edgeWidthFactor=arg1;
    int size = (edgeWidthFactor/3)+edgeWidthFactor/(t.m11()*1.414);
    graphLayout->setEdgeSize(size);
}

void MainWindow::on_nodeSizeSpinBox_valueChanged(int arg1)
{
    QTransform t = view->transform();
    nodeRadiusFactor=arg1;
    int size = (nodeRadiusFactor/3)+nodeRadiusFactor/(t.m11()*1.414);
    graphLayout->setNodeRadius(size);
}


void MainWindow::on_mechanicalForceSlider_valueChanged(int value)
{
    graphLayout->setSpring_RestingLength(value);
    QTimer::singleShot(100,this,[this](){  graphLayout->fitInView(); });
}

void MainWindow::on_electricalForceSlider_valueChanged(int value)
{
    graphLayout->setCharge(value);
    QTimer::singleShot(100,this,[this](){  graphLayout->fitInView(); });
}

void MainWindow::resizeEvent(QResizeEvent *event)
{
    QMainWindow::resizeEvent(event);
    if(event->size().width()>10 && event->size().height()>10)
        QTimer::singleShot(100,this,[this](){ graphLayout->fitInView(); });
}

void MainWindow::on_maxSpeedSpinBox_valueChanged(int arg1)
{
    graphLayout->setMaxSpeed(arg1);
}



