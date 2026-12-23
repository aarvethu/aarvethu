@flow:PUB-PAGE-SLA @role:public @ui-verified
Feature: Read the Service Level Agreement
  As a visitor I want to read this published policy so that I know the rules that apply before I use the platform.

  Background:
    Given I am signed out and I open the "Service Levels & Timelines" page

  Scenario: Visitor reads the "Service Levels & Timelines"
    When the page finishes loading
    Then I see the heading "Service Levels & Timelines"
    And I see the introduction "The timelines we work to for college review, our own support response, refunds and appeals — so you know what to expect and what to hold us to."
    And I see the badges "● Current version", "Version" and "Effective" with the published version and date
    And I see the document text under its headings
    And I see a "Documents" list in the side panel with all seven documents
    And I see related cards including "Terms & Conditions"

  Scenario: Visitor switches to another document from the side panel
    When I choose "Refund Policy" in the "Documents" list
    Then the "Refund Policy" page opens
    And "Refund Policy" is highlighted as the open document

  Scenario: Document is not published yet
    Given the "Service Levels & Timelines" document has not been published
    When the page loads
    Then I see "This document has not been published yet. Please check back later."
    And there is no "Retry" button

  Scenario: Signed-in visitor still reads the same published page
    Given I am signed in as a student
    When I open the "Service Levels & Timelines" page
    Then I still see the same "Service Levels & Timelines" text
