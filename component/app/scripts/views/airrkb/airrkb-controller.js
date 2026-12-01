
'use strict';

//
// airrkb-controller.js
// Manages the airrkb data page
//
// VDJServer Analysis Portal
// Web Interface
// https://vdjserver.org
//
// Copyright (C) 2026 The University of Texas Southwestern Medical Center
//
// Author: Sam Wollenburg <samuel.wollenburg@utsouthwestern.edu>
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

import { AIRRKB } from 'Scripts/backbone/backbone-airrkb';
import AIRRKBInfo from 'Scripts/models/airrkb-info';

import { AKCollection, AKOntologyCollection } from 'Scripts/collections/airrkb-collection';

import {AirrkbMainView } from 'Scripts/views/airrkb/airrkb-main';

import AirrkbFilterController from 'Scripts/views/utilities/airrkb-filter-controller';

// Community controller
function AirrkbController() {
    // the project view
    this.projectView = new AirrkbMainView({controller: this});

    // query results
    this.akResults = null;
    this.initAK = new AKCollection(null);

    // ontology lists
    this.tissueOntology = new AKCollection(null);
    this.diseaseOntology = new AKCollection(null);
    this.mhcOntology = new AKCollection(null);
    this.antigenOrganismOntology = new AKCollection(null);
    this.assayTypeOntology = new AKCollection(null);

    // kick off lazy loads
    this.ontologyDataPromise = this.lazyLoadOntologyData();

    // active filters
    this.airrkbFilterController = new AirrkbFilterController(this, true);
    this.airrkbFilterController.showFilter();

    // statistics
    this.show_statistics = true;

    // active visualizations
    this.visualizationController = null;
}

AirrkbController.prototype = {
    // return the main view, create it if necessary
    getView() {
        if (!this.projectView)
            this.projectView = new AirrkbMainView({controller: this});
        else if (this.projectView.isDestroyed())
            this.projectView = new AirrkbMainView({controller: this});
        return this.projectView;
    },

    showInitStatistics(queryString) {
        let statistics = this.initAK.initialStatistics();
        let filters = this.airrkbFilterController.getFilters();

        // TODO: the initial statistics hold numbers for different receptor types and species
        // so pick the appropriate set based upon the current filter
//         let stats = statistics[filters['receptor_type']];
//         if (!filters['host_species'] || filters['host_species'] == 'any')
//             stats = stats['any'];
//         else
//             stats = stats[filters['host_species']];

        this.projectView.init_stats = true;
        this.projectView.showChart(statistics);
        this.airrkbFilterController.showFilter();
        this.projectView.showButtonBar(false);

        // App.AppController.navController.emptyStatisticsBar();
        // App.AppController.navController.setStatisticsBar(this.chartsView, this, this.show_statistics);
    },

    doQuery: function(coll) {
        return new Promise((resolve, reject) => {
            coll.fetch()
                .then(function(data) { resolve(data); })
                .fail(function(error) { reject(error); });
            });
    },

    queryAK: async function(filter) {
        // generate collection with the API query based upon the filters
        var ak = new AKCollection(undefined, {sort_by:'bubble_up'});
        ak.addFilters(filter);
        this.projectView.receptor_type = filter.receptor_type;

        this.projectView.showLoading();

        // do the query
        this.akResults = null;
        var that = this;

        await this.doQuery(ak)
            .then(function() {
                that.akResults = ak;
                that.akResults.calcStatistics(filter);
                if(EnvironmentConfig.debug.airrkb) console.log('akResults', ak);
                that.showResultsPage();
            })
            .catch(function(error) {
                if(EnvironmentConfig.debug.airrkb) console.log('error from query: ' + JSON.stringify(error));
                that.akResults = null;
                that.projectView.showError();
            });

    },

    multiQueryAK: async function(filter) {
        // generate collection with the API query based upon the filters
        this.projectView.receptor_type = filter.receptor_type;
        this.projectView.showLoading();
        
        var ak = new AKCollection(undefined, {sort_by:'bubble_up'});

        if (filter.receptor_type === 'heavy-kl') {
            var akK = new AKCollection(undefined, {sort_by:'bubble_up'});
            var akL = new AKCollection(undefined, {sort_by:'bubble_up'});

            const filterK = { ...filter, receptor_type: 'heavy-kappa' };
            const filterL = { ...filter, receptor_type: 'heavy-lambda' };

            akK.addFilters(filterK);
            akL.addFilters(filterL);

            this.akResults = null;

            try {
                await Promise.all([
                    this.doQuery(akK),
                    this.doQuery(akL)
                ]);

                ak.add(akK.models);
                ak.add(akL.models);

                ak.assays = new AKCollection(undefined, {sort_by:'bubble_up'});
                ak.assays.add(akK.assays.models);
                ak.assays.add(akL.assays.models);

                this.akResults = ak;
                this.akResults.calcStatistics(filter);

                if(EnvironmentConfig.debug.airrkb) console.log('akResults', ak);
                this.showResultsPage();
            } catch(error) {
                if(EnvironmentConfig.debug.airrkb) console.log('error from query: ' + JSON.stringify(error));
                this.akResults = null;
                this.projectView.showError();
            }
        } else {
            this.queryAK(filter);
        }
    },

    lazyLoadOntologyData: async function() {
        // query ontology collections
        var tissueAK = new AKOntologyCollection(undefined, {ontology_field:'tissue'});
        var diseaseAK = new AKOntologyCollection(undefined, {ontology_field:'disease'});
        var assayTypeAK = new AKOntologyCollection(undefined, {ontology_field: 'assay_type'});
        var antigenOrganismAK = new AKOntologyCollection(undefined, {ontology_field:'antigen_organism'});
        var mhcAK = new AKOntologyCollection(undefined, {ontology_field:'mhc'});
        await Promise.all([this.doQuery(tissueAK), this.doQuery(diseaseAK), this.doQuery(assayTypeAK), this.doQuery(antigenOrganismAK), this.doQuery(mhcAK)])
            .then(() => {
                this.tissueOntology = tissueAK;
                this.diseaseOntology = diseaseAK;
                this.assayTypeOntology = assayTypeAK;
                this.antigenOrganismOntology = antigenOrganismAK;
                this.mhcOntology = mhcAK;
                return Promise.resolve();
            })
            .catch(function(error) {
                console.error('error getting ontology list: ' + JSON.stringify(error));
            });

    },

    applyFilter: function(filter) {
        if (filter) {
            if (filter.receptor_type !== 'heavy-kl') {
                this.queryAK(filter);
            } else {
                this.multiQueryAK(filter);
            }
            this.projectView.init_stats = false;
        } else {
            this.akResults = null;
            this.showInitStatistics();
        }
    },

    showResultsPage: async function() {
        await this.ontologyDataPromise;
        // console.log(this.tissueOntology);

        if (this.akResults) {
            this.akResults.sort();
            this.projectView.showChart(this.akResults.statistics);
            this.airrkbFilterController.showFilter();
            App.AppController.navController.setFilterBarIconStatus(false);
            this.projectView.showButtonBar(true);
        } else this.showInitStatistics();
    },

    shouldToggleStatisticsBar: function() {
        return true;
    },

    didToggleStatisticsBar: function(status) {
        this.show_statistics = status;
    },

    showStatistics: function() {
        return this.show_statistics;
    },
};
export default AirrkbController;
