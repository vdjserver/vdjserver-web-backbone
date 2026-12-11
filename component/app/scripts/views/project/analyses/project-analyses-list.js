//
// project-analyses-list.js
// List of analyses for projects
//
// VDJServer Analysis Portal
// Web Interface
// https://vdjserver.org
//
// Copyright (C) 2022 The University of Texas Southwestern Medical Center
//
// Author: Scott Christley <scott.christley@utsouthwestern.edu>
//
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published
// by the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.
//
// This program is distributed in the hope that it will be useful,
// but WITHOUT ANY WARRANTY; without even the implied warranty of
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
// GNU Affero General Public License for more details.
//
// You should have received a copy of the GNU Affero General Public License
// along with this program.  If not, see <https://www.gnu.org/licenses/>.
//

import Backbone from 'backbone';
import Marionette from 'backbone.marionette';
import Handlebars from 'handlebars';
import 'bootstrap-select';
import MessageModel from 'Scripts/models/message';
import ModalView from 'Scripts/views/utilities/modal-view';
import LoadingView from 'Scripts/views/utilities/loading-view';

// analysis summary view
import summary_template from 'Templates/project/analyses/project-analyses-summary.html';
var AnalysisSummaryView = Marionette.View.extend({
    template: Handlebars.compile(summary_template),

    initialize: function(parameters) {
        // our controller
        if (parameters && parameters.controller)
            this.controller = parameters.controller;

    },

    templateContext() {
        return {
            // age_display: this.model.getAgeDisplay(),
            // species_display: this.model.getSpeciesDisplay(),
        }
    },

});

// analysis detail/edit/started/finished view
import detail_template from 'Templates/project/analyses/project-analyses-detail.html';
var AnalysisDetailView = Marionette.View.extend({
    template: Handlebars.compile(detail_template),
    analysisDetailView: this,

    regions: {
        toolSubviewButtonsRegion: '#project-analysis-tool-subview-buttons',
        parameterRegion: '#project-analysis-parameter',
        completedRegion: '#project-analysis-completed'
    },

    initialize: function(parameters) {
        // our controller
        if (parameters && parameters.controller)
            this.controller = parameters.controller;
        this.controller.analysisDetailView = this;

        // this.current_tool = 
        // this.showParameterVDJPipe = true;
    },

    templateContext() {
        if(EnvironmentConfig.debug.project.analyses) console.log('pal templateContext this.model:', this.model);
        if(EnvironmentConfig.debug.project.analyses) console.log(this.controller);

        var colls = this.controller.getCollections();
        var value = this.model.get('value');

        // is it the primary analysis
        var primary_analysis = false;
        if (value['primary']) primary_analysis = true;

        // set flags for different statuses
        // this overrides the summary view as submitted analyses are immutable
        // should also prevent edit mode
        var view_mode = this.model.view_mode;
        var is_started = false;
        if (value['status'] == 'STARTED') {
            is_started = true;
            view_mode = 'started';
        }
        var is_error = false;
        if (value['status'] == 'FAILED') {
            is_error = true;
            view_mode = 'error';
        }
        var is_finished = false;
        if (value['status'] == 'FINISHED') {
            is_finished = true;
            view_mode = 'finished';
        }

        var is_cancelled = false;
        if (value['status'] == 'CANCELLED') {
            is_cancelled = true;
            view_mode = 'cancelled';
        }

        var is_archived = false;
        if (this.model.get('name') == 'archived_analysis') {
            is_archived = true;
        }

        // TODO: we currently hard-code to max 3 steps in workflow
        var workflow_mode = value['workflow_mode'];
        var apps = EnvironmentConfig.apps;
        var workflows = EnvironmentConfig.workflows;
        var step1 = null, step2 = null, step3 = null;
        var workflow_name, version_display;
        var primary_activity = false;
        var has_airr_tsv = false;
        var allow_repertoire_input = false;
        var allow_group_input = false;
        var allow_analysis_input = false;
        var analysis_list = [];

        // check if it is a tool application
        if (apps[workflow_mode]) {
            workflow_name = apps[workflow_mode]['vdjserver:name'] + " Tool";
            version_display = value['activity']['vdjserver:activity:' + workflow_mode]['vdjserver:app:version'];
            let app_id = value['activity']['vdjserver:activity:' + workflow_mode]['vdjserver:app:name']
                + '-' + value['activity']['vdjserver:activity:' + workflow_mode]['vdjserver:app:version'];
            if (apps[workflow_mode]['activity'][app_id]) {
                if (apps[workflow_mode]['activity'][app_id]['vdjserver:app:default']) primary_activity = true;
            }
            for (let g in apps[workflow_mode]['vdjserver:activity:generates']) {
                if (apps[workflow_mode]['vdjserver:activity:generates'][g] == "vdj_sequence_annotation") has_airr_tsv = true;
            }

            if (apps[workflow_mode]['vdjserver:input:selects']['Repertoire']) allow_repertoire_input = true;
            if (apps[workflow_mode]['vdjserver:input:selects']['RepertoireGroup']) allow_group_input = true;
            if (apps[workflow_mode]['vdjserver:input:selects']['PreviousAnalyses']) allow_analysis_input = true;

            step1 = {
                html_id: workflow_mode,
                name: apps[workflow_mode]['vdjserver:name']
            };


            if (allow_analysis_input) {
                let al = colls.analysisList.getPreviousAnalyses(workflow_mode);
                if(EnvironmentConfig.debug.project.analyses) console.log(al);
                for (let i = 0; i < al.length; ++i) {
                    let m = al.at(i);
                    let mv = m.get('value');
                    let dname = mv['workflow_name'] + " " + mv['activity']['vdjserver:activity:' + mv['workflow_mode']]['vdjserver:app:version'];
                    if (mv['workflow_description']) dname += ' : ' + mv['workflow_description'];
                    analysis_list.push({ displayName: dname, uuid: m.get('uuid'), selected: false });
                }
            }
        }

        const analysisMap = {};
        analysis_list.forEach(analysis => {
            analysisMap[analysis.uuid] = analysis.displayName;
        });

        // check if it is a workflow
        if (workflows[workflow_mode]) {
            var workflow = workflows[workflow_mode];
            workflow_name = workflow['vdjserver:name'];
            step1 = {
                html_id: workflow['vdjserver:activity:pipeline'][0],
                name: apps[workflow['vdjserver:activity:pipeline'][0]]['vdjserver:name']
            };
            if (workflow['vdjserver:activity:pipeline'].length > 1) {
                step2 = {
                    html_id: workflow['vdjserver:activity:pipeline'][1],
                    name: apps[workflow['vdjserver:activity:pipeline'][1]]['vdjserver:name']
                };
            }
            if (workflow['vdjserver:activity:pipeline'].length > 2) {
                step3 = {
                    html_id: workflow['vdjserver:activity:pipeline'][2],
                    name: apps[workflow['vdjserver:activity:pipeline'][2]]['vdjserver:name']
                };
            }
        }

        // create displayName for repertoires
        var rep_list = [];
        if (allow_repertoire_input) {
            colls.repertoireList.models.forEach(repertoire => {
                // Define the display name
                var displayName = "";
                var rep_value = repertoire.get('value');
    
                // Add repertoire name
                var repertoireName = rep_value['repertoire_name'];
                if(repertoireName) {displayName += "Repertoire: " + repertoireName + ",";}
    
                // Add subject name
                var subjectName = rep_value['subject_id'];
                if(subjectName) {
                    if(displayName) {displayName += " ";}
                    displayName += "Subject: " + subjectName + ",";
                }
    
                // Add sample names
                var sampleNames = [];
                repertoire.sample.models.forEach(sample => {
                    sampleNames.push(sample.get('value')['sample_id']);
                })
                if(sampleNames) {
                    if(displayName) {displayName += " ";}
                    displayName += "Sample";
                    if(sampleNames.length > 1) {displayName += "s";}
                    displayName += ":";
                    sampleNames.forEach(sampleName => {
                        displayName += " " + sampleName + ",";
                    });
                }
    
                // Remove dangling ","
                if(displayName) {displayName = displayName.slice(0,-1);}
    
                rep_list.push({ uuid:repertoire.get('uuid'), displayName:displayName, selected:false });
            });
        }
        
        const repMap = {};
        rep_list.forEach(rep => {
            repMap[rep.uuid] = rep.displayName;
        });

        // create displayName for repertoire groups
        var group_list = [];
        if (allow_group_input) {
            colls.groupList.models.forEach(group => {
                // Define the display name
                var displayName = "";
                var group_value = group.get('value')
    
                // Add group name
                var groupName = group_value['repertoire_group_name'];
                if(groupName) {displayName += "Group: " + groupName;} // should always be truthy
    
                // Add number of repertoires
                var numReps = group_value['length'];
                if(numReps) { // should always be truthy
                    if(displayName) {displayName += " ";} // should always be truthy
                    displayName += "("+numReps+" repertoires)";
                }

                group_list.push({ uuid:group.get('uuid'), displayName:displayName, selected:false });
            });
        }

        const groupMap = {};
        group_list.forEach(group => {
            groupMap[group.uuid] = group.displayName;
        });

        var allow_airr_input = true;
        if (!allow_group_input && !allow_repertoire_input) allow_airr_input = false;

        function extract(entries, a, b, map) {
            return Object.entries(entries)
                .map(([key]) => key.split(':'))
                .filter(parts => parts[0] === a && parts[1] === b)
                .map(parts => ({
                    uuid: parts[2],
                    displayName: map[parts[2]] || parts[2],
                    selected: true
                }));
        }

        var used = {
            repertoires: extract(value.entity, 'airr', 'Repertoire', repMap),
            groups: extract(value.entity, 'airr', 'RepertoireGroup', groupMap),
            analyses: extract(value.entity, 'vdjserver', 'analysis', analysisMap)
        };

        if (used['repertoires'])
            for (let i=0; i<rep_list.length; i++)
                for (let ii=0; ii<used['repertoires'].length; ii++)
                    if (rep_list[i].uuid === used['repertoires'][ii].uuid)
                        rep_list[i].selected = true;
                    
        if (used['groups'])
            for (let i=0; i<group_list.length; i++)
                for (let ii=0; ii<used['groups'].length; ii++)
                    if (group_list[i].uuid === used['groups'][ii].uuid)
                        group_list[i].selected = true;
                    
        if (used['analyses'])
            for (let i=0; i<analysis_list.length; i++)
                for (let ii=0; ii<used['analyses'].length; ii++)
                    if (analysis_list[i].uuid === used['analyses'][ii].uuid)
                        analysis_list[i].selected = true;
                    
        return {
            view_mode: view_mode,
            is_started: is_started,
            is_error: is_error,
            is_finished: is_finished,
            is_archived: is_archived,
            rep_list: rep_list,
            group_list: group_list,
            workflow_name: workflow_name,
            version_display: version_display,
            primary_activity: primary_activity,
            primary_analysis: primary_analysis,
            has_airr_tsv: has_airr_tsv,
            step1: step1,
            step2: step2,
            step3: step3,
            allow_airr_input,
            allow_repertoire_input,
            allow_group_input,
            allow_analysis_input,
            analysis_list: analysis_list,
            is_complete: true,
            used: used,
            jobs_maintenance: EnvironmentConfig.agave.maintenance && EnvironmentConfig.agave.maintenanceType.jobs,
            filesys_maintenance: EnvironmentConfig.agave.maintenance && EnvironmentConfig.agave.maintenanceType.filesys
        }
    },

    onAttach() {
        // setup popovers and tooltips
        $('[datatoggle="popover"]').popover({
            trigger: 'hover'
        });

        $('[data-toggle="tooltip"]').tooltip();

        // init boostrap-select
        $('.selectpicker').selectpicker();

        $('.selectpicker.selectpicker-rep-group').selectpicker().on('loaded.bs.select rendered.bs.select', function () {
            let $menu = $(this).parent().find('.bs-actionsbox');

            if ($menu.find('.custom-actions').length === 0) {
                $menu.html(`
                    <div class="custom-actions d-flex">
                        <button type="button" class="btn btn-sm bs-select-all flex-fill select-groups">Select All Repertoire Groups</button>
                        <button type="button" class="btn btn-sm bs-select-all flex-fill select-repertoires">Select All Repertoires</button>
                        <button type="button" class="btn btn-sm bs-deselect-all flex-fill deselect-all">Deselect All</button>
                    </div>
                `);
            }
        });
    },

    events: {
        // analysis stuff
        'change .form-control-analysis' : 'updateField',
        'click .tool-button' : 'toggleToolButtonsView',
        'click .tool-subview-button' : 'toggleParameterView',
        'change .value-select': 'updateDropDown',
        // action buttons
        'click #project-analysis-copy-uuid' : function(e) {
            var text = this.model.get('uuid');
            if (text) navigator.clipboard.writeText(text);
        },
        'click #project-analysis-mark-airr-primary' : function(e) { this.controller.setPrimaryAnalysis(this.model, 'replace'); },
        'click #project-analysis-remove-airr-primary' : function(e) { this.controller.setPrimaryAnalysis(this.model, 'remove'); },
        'click #project-analysis-duplicate' : function(e) {
            this.controller.duplicateAnalysis(e, this.model);
        },
        'click #project-analysis-archive' : function(e) {
            this.controller.archiveAnalysis(e, this.model);
        },
        'click #project-analysis-unarchive' : function(e) {
            this.controller.unarchiveAnalysis(e, this.model);
        },
        // selectpicker buttons
        'click .select-groups': 'selectGroups',
        'click .select-repertoires': 'selectRepertoires',
        'click .deselect-all': 'deselectAll'
    },

    updateField: function(e) {
        this.model.updateField(e.target.name, e.target.value);
    },

    /**
    * Toggles the subview for the pipeline tool clicked.
    * Either replaces or removes the subview.
    * For highlighting to work, tool div needs ".subview-button" class and have an id of "project-analysis-<toolName>"
    */
    toggleToolButtonsView: async function(e){
        if (e) {e.preventDefault();}

        let prevTool = null;
        if (this.toolName) {
            prevTool = this.toolName;
        }
        if (e) {
            this.toolName = e.target.name;  
        } else {
            let workflow_mode = this.controller.controller.projectAnalysesController.analysisList.at(0).get('value')['workflow_mode'];
            if (workflow_mode in EnvironmentConfig.apps) {
                this.toolName = workflow_mode;
            } else if (workflow_mode in EnvironmentConfig.workflows) {
                this.toolName = EnvironmentConfig.workflows[workflow_mode]['vdjserver:activity:pipeline'][0]
            }
            
        }
        if(EnvironmentConfig.debug.project.analyses) console.log(this.toolName);
        // show/switch tool
        let showView = true;
        var toolSubviewButtonsRegion = this.getRegion('toolSubviewButtonsRegion');
        var parameterRegion = this.getRegion('parameterRegion');
        if (toolSubviewButtonsRegion.hasView()) {
            if (parameterRegion.hasView()) {parameterRegion.empty()}
            toolSubviewButtonsRegion.empty();
            if (prevTool == this.toolName) {showView = false;}
        }
        if (showView) {
            if (this.controller.toolViewMap[this.toolName]) {
                let pview = new this.controller.toolButtonsView({controller: this.controller, model: this.model}) // toolName: toolName ***
                this.showChildView('toolSubviewButtonsRegion', pview);

                // TODO: Dynamically pick intro subview screen for tool ***
                pview = new this.controller.toolViewMap[this.toolName]({controller: this.controller, model: this.model.toolParameters[this.toolName], parentModel: this.model});
                this.showChildView('parameterRegion', pview);
                $(this.el).find(`#project-analyses-tool-subview-button-parameters`).addClass('btn-active');

            } else { console.error('no tool view'); } // TODO: show error subview?
        }

        // highlights button
        const btn = $(this.el).find(`#project-analysis-${this.toolName}`);
        this.$('.tool-button').each(function() {
            if($(this).is(btn)) {
                if(btn.hasClass('btn-active')) {btn.removeClass('btn-active');}
                else {btn.addClass('btn-active');}
            } else {$(this).removeClass('btn-active');}
        })
    },
    toggleParameterView: async function(e) {
        e.preventDefault();
        
        if (e.target.name == "parameters") {
            this.toolSubviewName = this.toolName;
        } else {
            this.toolSubviewName = e.target.name;
        }
        if(EnvironmentConfig.debug.project.analyses) console.log(this.toolName, this.toolSubviewName);
        
        // setup Collections
        let subviewFileCollection = new Backbone.Collection();
        let includeTags = [];
        let useTags = [];

        if (this.toolSubviewName == "parameters") {
            includeTags = [];
        } else if (this.toolSubviewName == "outfiles") {
            // excludeTags = ["sequence", "airr-fail-makedb", "vdj_sequence_annotation", "assigned_clones", "allele_clones", "gene_clones", "prov", "archive"];
            includeTags = EnvironmentConfig.apps[this.toolName]["vdjserver:display:tags"]["OutputFiles"];
            // load provenance
            if (!this.model.provenance[this.toolName]) {
                this.showChildView('parameterRegion', new LoadingView({}));
                await this.model.loadProvenance(this.toolName)
                    .catch(function(error) {
                        var message = new MessageModel({
                            'header': "Provenance Loading Error",
                            'body':   "Unable to load provenance file. There might have been an error with the job.",
                            'cancelText': "Close",
                            'serverError': error
                        });
        
                        var view = new ModalView({model: message});
                        App.AppController.startModal(view, this, null, null);
                        $('#modal-message').modal('show');

                        if(EnvironmentConfig.debug.project.analyses) console.log(error);
                            return false;
                });
            }
        } else if (this.toolSubviewName == "charts") {
            // excludeTags = ["sequence", "airr-fail-makedb", "vdj_sequence_annotation", "assigned_clones", "allele_clones", "gene_clones"];
            includeTags = EnvironmentConfig.apps[this.toolName]["vdjserver:display:tags"]["SummaryFiles"];
            // load provenance
            if (!this.model.provenance[this.toolName]) {
                this.showChildView('parameterRegion', new LoadingView({}));
                await this.model.loadProvenance(this.toolName)
                    .catch(function(error) {
                        var message = new MessageModel({
                            'header': "Provenance Loading Error",
                            'body':   "Unable to load provenance file. There might have been an error with the job.",
                            'cancelText': "Close",
                            'serverError': error
                        });
        
                        var view = new ModalView({model: message});
                        App.AppController.startModal(view, this, null, null);
                        $('#modal-message').modal('show');

                        if(EnvironmentConfig.debug.project.analyses) console.log(error);
                            return false;
                });
            }
        }
        if(EnvironmentConfig.debug.project.analyses) console.log(this.model.getUniqueTagsForTool(this.toolName));
        useTags = this.model.getUniqueTagsForTool(this.toolName).filter(tag=>includeTags.includes(tag));
        for (let useTag of useTags) {
            let currTagEntities = this.model.getEntitiesWithTag(this.toolName, useTag);
            subviewFileCollection.add(currTagEntities.models);
        }
        if(EnvironmentConfig.debug.project.analyses) console.log('pal, subviewFileCollection', subviewFileCollection);

        // show/switch subview
        if (this.controller.toolViewMap[this.toolName]) {
            // let model = new this.model.toolParameters[this.toolSubviewName];
            let pview = new this.controller.toolViewMap[this.toolSubviewName]({controller: this.controller, model: this.model.toolParameters[this.toolSubviewName], parentModel: this.model});
            if (this.toolSubviewName == 'outfiles' || this.toolSubviewName == 'charts') {
                pview = new this.controller.toolViewMap[this.toolSubviewName]({controller: this.controller, model: this.model.toolParameters[this.toolSubviewName], collection:subviewFileCollection, parentModel: this.model});
            }
            this.showChildView('parameterRegion', pview);
        } else { console.error('no tool view'); } // TODO: show error subview?

        // highlights button
        const btn = $(this.el).find(`#project-analyses-tool-subview-button-${e.target.name}`);
        this.$('.tool-subview-button').each(function() {
            if($(this).is(btn)) {
                if(!btn.hasClass('btn-active')) {btn.addClass('btn-active');}
            } else {$(this).removeClass('btn-active');}
        })
    },
    toggleCompletedView: function(e) {
        e.preventDefault();
        let subviewName = e.target.name;

        // show/switch subview
        let showView = true;
        var completedRegion = this.getRegion('completedRegion');
        if (completedRegion.hasView()) {
            // hide if clicked the same tool button
            var toolName = completedRegion.currentView.toolName;
            if (toolName == subviewName) {completedRegion.empty(); showView = false;}
        }
        if (showView) {
            if (this.controller.toolViewMap[subviewName]) {
                let pview = new this.controller.toolViewMap[subviewName]({controller: this.controller, model: this.model.toolParameters[subviewName], parentModel: this.model});
                this.showChildView('completedRegion', pview);
            } else { console.error('no tool view'); } // TODO: show error subview?
        }

        // highlights button
        const btn = $(this.el).find(`#project-analysis-${subviewName}`);
        this.$('.subview-button').each(function() {
            if($(this).is(btn)) {
                if(btn.hasClass('btn-active')) {btn.removeClass('btn-active');}
                else {btn.addClass('btn-active');}
            } else {$(this).removeClass('btn-active');}
        })
    },

    updateDropDown: function(e) {
        if (e.target.name == 'previous-analysis-select') {
            let ops = e.target.selectedOptions;
            if (ops.length == 0) this.model.setJobFilesEntities(null);
            else {
                let colls = this.controller.getCollections();
                let analyses = [];
                for (let i=0; i < ops.length; ++i) {
                    if (ops[i].getAttribute('name') == 'analysis') analyses.push(colls.analysisList.get(ops[i]['id']));
                }
                this.model.setJobFilesEntities(analyses);
            }
        }

        if (e.target.name == 'repertoire-analysis-select') {
            let ops = e.target.selectedOptions;
            if (ops.length == 0) {
                this.model.setRepertoireEntities(null);
                this.model.setRepertoireGroupEntities(null);
            } else {
                let colls = this.controller.getCollections();
                let reps = [];
                let groups = [];
                for (let i=0; i < ops.length; ++i) {
                    if (ops[i].getAttribute('name') == 'group') groups.push(colls.groupList.get(ops[i]['id']));
                    if (ops[i].getAttribute('name') == 'repertoire') reps.push(colls.repertoireList.get(ops[i]['id']));
                }
                this.model.setRepertoireEntities(reps);
                this.model.setRepertoireGroupEntities(groups);
                //this.model.setEntities(reps, groups);
            }
        }
    },

    // for select picker .bs-actionsbox .custom-actions buttons
    selectGroups: function(e) {
        e.preventDefault();

        let $select = this.$(e.target).closest('.bootstrap-select').find('select');
        $select.find('option[name="group"]').prop('selected', true);
        $select.selectpicker('refresh');
        
        e.target = this.$(e.target).closest('.bootstrap-select').find('select')[0]
        this.updateDropDown(e);
    },

    selectRepertoires: function(e) {
        e.preventDefault();

        let $select = this.$(e.target).closest('.bootstrap-select').find('select');
        $select.find('option[name="repertoire"]').prop('selected', true);
        $select.selectpicker('refresh');

        e.target = this.$(e.target).closest('.bootstrap-select').find('select')[0]
        this.updateDropDown(e);
    },

    deselectAll: function(e) {
        e.preventDefault();

        let $select = this.$(e.target).closest('.bootstrap-select').find('select');
        $select.find('option').prop('selected', false);
        $select.selectpicker('refresh');
        
        e.target = this.$(e.target).closest('.bootstrap-select').find('select')[0]
        this.updateDropDown(e);
    },
});

// Container view for analysis detail
// There are three analysis views: summary, detail and edit
// detail and edit are the same layout, but either in read or edit mode
var AnalysisContainerView = Marionette.View.extend({
    template: Handlebars.compile('<div id="project-analysis-container"></div>'),

    // one region for contents
    regions: {
        containerRegion: '#project-analysis-container'
    },

    initialize: function(parameters) {
        // our controller
        if (parameters && parameters.controller)
            this.controller = parameters.controller;

        // save state in model
        // if editing, leave in edit
        // get default view mode from controller
        if (this.model.view_mode != 'edit')
            this.model.view_mode = this.controller.getViewMode();

        this.showAnalysisView();
    },

    showAnalysisView() {
        // Choose which view class to render
        let new_view = new AnalysisDetailView({controller: this.controller, model: this.model});

        switch (this.model.view_mode) {
            case 'detail':
            case 'edit':
                this.showChildView('containerRegion',new_view);
                new_view.toggleToolButtonsView();
                break;
            case 'summary':
            default:
                this.showChildView('containerRegion',new_view);
                break;
        }
    },

});

// list of analyses
var AnalysesListView = Marionette.CollectionView.extend({
    template: Handlebars.compile("<div></div>"),

    initialize: function(parameters) {
        // our controller
        if (parameters && parameters.controller)
            this.controller = parameters.controller;

        this.childView = AnalysisContainerView;
        this.childViewOptions = { controller: this.controller };
    }
});

export default AnalysesListView;
