@flow:SUP-SPONSOR-VIEW @role:support @ui-verified
Feature: Review sponsorship campaigns
  As a support user I want to see sponsorship campaigns awaiting review so that I can moderate them.

  Background:
    Given I am signed in as a support user and I open the "Sponsor Campaigns" tab of the support console

  Scenario: Support user sees campaigns
    Then I see the sponsor campaigns with the college, placement, budget, status and creative

  Scenario: No campaigns
    Then the list is empty and no error is shown

  Scenario: Visitor who is not support staff
    Given I am signed out
    When I open the "Sponsor Campaigns" tab
    Then I am asked to sign in as a support user
