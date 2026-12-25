@flow:GUIDE-LEADS-VIEW @role:guide @ui-verified
Feature: Browse available leads
  As a guide I want to see student leads that match my preferences so that I can choose whom to help.

  Background:
    Given I am signed in as a guide and I open the "Leads" tab of the guide console

  Scenario: Guide sees matching leads
    Then I see the tabs for lead priority
    And each lead shows the student name, "High-Intent" where marked, the college or "College not specified", the city or "Location not shared" and a masked mobile number
    And I see "Priority Exclusive" and "Pilot Programme" labels where they apply

  Scenario: Guide acquires a lead
    When I choose "Acquire lead"
    Then I see "Lead acquired — free under pilot" or "Lead acquired"
    And the lead moves to "Acquired leads"
    And I see the actions "Reveal phone" and "Share my contact"

  Scenario: Guide acquires a guidance lead
    When a lead is a "Guidance request" and I choose "Accept guidance — free under pilot"
    Then the guidance request is accepted and the student appears in my students list

  Scenario: Acquiring a lead is charged or counted once
    When I acquire an eligible lead
    Then one successful assignment consumes the approved amount or quota once
    And a double click, missing balance or expired consent creates no duplicate charge or disclosure

  Scenario: No leads match
    Given no lead matches my preferences
    Then I see "No matched leads" with "New student intent appears here in real time."
    And in "Acquired leads" I see "No acquired leads" with "Acquire one lead at a time to unlock contact actions."
